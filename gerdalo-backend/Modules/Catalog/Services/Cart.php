<?php

namespace Modules\Catalog\Services;

use App\Services\ContentLocale;
use App\Services\MarketplaceSettings;
use Brick\Math\BigRational;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Catalog\Services\Orders\OrderHold;
use Modules\Catalog\Services\Orders\OrderWorkflow;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * The shopping cart of one owner (F-231 to F-241). Before shipping every line has its own
 * 30 minutes; entering shipping replaces them with one shared reservation that holds stock.
 */
final class Cart
{
    public const LINE_MINUTES = 30;

    public function __construct(
        private readonly OrderRows $orders,
        private readonly PriceEngine $engine,
        private readonly RawCatalogInventory $inventory,
        private readonly OrderHold $holds,
    ) {}

    /** Releases ended reservations and drops ended lines of every owner. */
    public function sweep(): void
    {
        foreach (DB::table('cart_reservations')->where('expires_at', '<=', now())->pluck('user_id') as $user) {
            DB::transaction(function () use ($user) {
                $ended = DB::table('cart_reservations')->where('user_id', $user)->where('expires_at', '<=', now())->lockForUpdate()->first();
                if (!$ended) return;
                foreach (DB::table('cart_lines')->where('user_id', $user)->whereNull('removed_at')->lockForUpdate()->get() as $line) {
                    $this->drop($line, 'reservation');
                }
                DB::table('cart_reservations')->where('user_id', $user)->delete();
            }, 3);
        }
        $ids = DB::table('cart_lines')->whereNull('removed_at')->where('expires_at', '<=', now())->pluck('id');
        foreach ($ids as $id) {
            DB::transaction(function () use ($id) {
                $line = DB::table('cart_lines')->where('id', $id)->whereNull('removed_at')
                    ->where('expires_at', '<=', now())->lockForUpdate()->first();
                if ($line) $this->drop($line, 'expired');
            }, 3);
        }
        DB::table('cart_lines')->where('removed_at', '<=', now()->subDay())->delete();
        $this->holds->sweep();
    }

    /** @param bool $basis adds each live line's discountable parts, for discount codes on the server only */
    public function show(CartOwner $owner, string $locale, bool $basis = false): array
    {
        return $this->locked($owner, fn () => $this->view($owner, $locale, $basis));
    }

    /** show() for a caller that already holds exclusive() and its own transaction. */
    public function view(CartOwner $owner, string $locale, bool $basis = false): array
    {
        $state = $this->sync($owner);
        $live = $state->lines->whereNull('problem');

        return $this->present($owner, $state, $locale)
            + ($basis ? ['basis' => $live->pluck('basis')->values()->all(), 'pricing' => $live->pluck('pricing', 'id')->all()] : []);
    }

    /** Keeps every other action on this cart out while an order is placed or settled. */
    public function exclusive(CartOwner $owner, Closure $action): mixed
    {
        return Cache::lock('cart:'.$owner->key(), 30)->block(10, $action);
    }

    /**
     * A paid order takes its goods out of stock and out of the cart. Runs inside the caller's
     * transaction; false, with nothing changed, when another buyer has the stock by now.
     */
    public function sell(int $user, int $order, iterable $lines): bool
    {
        try {
            DB::transaction(function () use ($user, $order, $lines) {
                foreach ($lines as $sold) {
                    $line = DB::table('cart_lines')->where('id', $sold->cart_line_id)->where('user_id', $user)->lockForUpdate()->first();
                    if ($line) {
                        $rest = $line->removed_at ? 0 : max(0, (int) $line->quantity - (int) $sold->quantity);
                        $this->hold($line, min((int) $line->held, $rest), (int) $line->held_variant_id);
                        $rest ? DB::table('cart_lines')->where('id', $line->id)->update(['quantity' => $rest])
                            : DB::table('cart_lines')->where('id', $line->id)->delete();
                    }
                    $variant = Variant::lockForUpdate()->findOrFail($sold->source_variant_id);
                    $before = (int) $variant->stock;
                    $after = $before - (int) $sold->quantity;
                    if ($after < (int) $variant->reserved_stock) throw new CartError('stock');
                    $variant->stock = $after;
                    $variant->version++;
                    $variant->save();
                    DB::table('inventory_changes')->insert([
                        'variant_id' => $variant->id, 'actor_id' => $user, 'before' => $before, 'after' => $after,
                        'delta' => $after - $before, 'reason' => "فروش سفارش $order", 'created_at' => now(), 'updated_at' => now(),
                    ]);
                }
                if (!DB::table('cart_lines')->where('user_id', $user)->whereNull('removed_at')->exists()) {
                    DB::table('cart_reservations')->where('user_id', $user)->delete();
                }
            });
        } catch (CartError) {
            return false;
        }

        return true;
    }

    /** A cancelled paid order gives its goods back to stock. Runs inside the caller's transaction. */
    public function takeBack(int $user, int $order): void
    {
        foreach (DB::table('order_lines')->where('order_id', $order)->orderBy('source_variant_id')->get() as $sold) {
            $variant = Variant::lockForUpdate()->findOrFail($sold->source_variant_id);
            $before = (int) $variant->stock;
            $variant->stock = $before + (int) $sold->quantity;
            $variant->version++;
            $variant->save();
            DB::table('inventory_changes')->insert([
                'variant_id' => $variant->id, 'actor_id' => $user, 'before' => $before, 'after' => $variant->stock,
                'delta' => (int) $sold->quantity, 'reason' => "لغو سفارش $order", 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function add(CartOwner $owner, int $product, int $variant, int $expected, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $product, $variant, $expected, $locale) {
            $this->sync($owner);
            $draft = (object) ['variant_id' => $variant, 'product_id' => $product, 'design' => null];
            $line = $this->addLine($owner, $draft, '', $expected, fn () => $this->readyLabel($product, $variant));

            return $this->present($owner, $this->sync($owner), $locale) + ['line' => $line];
        });
    }

    /**
     * A raw product with a design pack (F-277 to F-280). The pack is one per model and pack however
     * many pieces or combinations carry it, and "urgent" belongs to that pack (D-04).
     *
     * @param int $expected goods price of one piece the buyer saw
     * @param int $expectedPack pack price, with the rush tariff when it was chosen
     */
    public function addPack(CartOwner $owner, int $variant, int $pack, bool $urgent, int $quantity, int $expected, int $expectedPack, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $variant, $pack, $urgent, $quantity, $expected, $expectedPack, $locale) {
            $this->sync($owner);
            $new = (object) ['variant_id' => $variant, 'product_id' => null, 'design' => null, 'pack_id' => $pack, 'pack_urgent' => $urgent];
            $found = $this->inspect($new);
            if ($found['problem']) throw new CartError($found['problem'] === 'pack' ? 'pack' : 'unavailable');
            $rush = DesignPacks::rush();
            if ($urgent && $rush === null) throw new CartError('rush', 409);
            $amount = (int) $found['pack']->price_toman + ($urgent ? $rush : 0);
            if ($amount !== $expectedPack) throw new CartError('price', 409, ['price' => $expected, 'pack' => $amount]);

            $label = fn () => $this->designLabel(['variant' => $variant, 'pages' => []]);
            $id = $this->addLine($owner, $new, "pack:$pack", $expected, $label);
            $wanted = (int) DB::table('cart_lines')->where('id', $id)->value('quantity') + $quantity - 1;
            DB::table('cart_lines')->where('id', $id)->update(['quantity' => $wanted]);
            $this->rush($owner, $found['source']->product_model_id, $pack, $urgent, $amount);

            $state = $this->sync($owner);
            // Never fewer pieces than asked for without saying so.
            if ($state->lines->firstWhere('id', $id)->quantity < $wanted) throw new CartError('stock');

            return $this->present($owner, $state, $locale) + ['line' => $id];
        });
    }

    /** "I am in a hurry" for the pack of one line, and so for every line sharing that pack. */
    public function setUrgent(CartOwner $owner, string $id, bool $urgent, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $id, $urgent, $locale) {
            $line = $this->sync($owner)->lines->firstWhere('id', $id);
            if (!$line) throw new CartError('expired', 410);
            if (!$line->pack) throw new CartError('pack');
            $rush = DesignPacks::rush();
            if ($urgent && $rush === null) throw new CartError('rush', 409);
            // The buyer chose this tariff on screen, so it is not announced again as a price change.
            $this->rush($owner, $line->pack['model'], (int) $line->pack_id, $urgent, (int) $line->pack['row']->price_toman + ($urgent ? $rush : 0));

            return $this->present($owner, $this->sync($owner), $locale);
        });
    }

    private function rush(CartOwner $owner, int $model, int $pack, bool $urgent, int $seen): void
    {
        $variants = DB::table('catalog_variants')->where('product_model_id', $model)->pluck('id');
        $owner->lines()->where('pack_id', $pack)->whereIn('variant_id', $variants)
            ->update(['pack_urgent' => $urgent, 'seen_pack' => $seen]);
    }

    /**
     * One more of an ordered line, in exactly the ordered version and at today's price. Returns null,
     * or why it cannot be bought again: stock, design (permission or a deleted design) or stopped.
     */
    public function again(CartOwner $owner, object $ordered, string $locale): ?string
    {
        return $this->locked($owner, function () use ($owner, $ordered) {
            $this->sync($owner);
            $new = (object) ['variant_id' => (int) $ordered->variant_id, 'product_id' => $ordered->product_id,
                'design' => $ordered->design, 'project_id' => $ordered->project_id, 'print_revision' => $ordered->print_revision,
                'design_version_id' => $ordered->design_version_id ?? null];
            if ($new->design_version_id) {
                // A private product belongs to the buyer of the order it was designed for.
                if (!self::ownsDesign($owner->user, (int) $new->design_version_id)) return 'design';
                $new->product_id = $new->design = $new->project_id = $new->print_revision = null;
                $key = "private:$new->design_version_id";
                $label = fn () => $this->designLabel(['variant' => $new->variant_id, 'pages' => []]);
            } elseif (!$ordered->product_id) {
                if (!$ordered->project_id) return 'stopped';
                if (!DB::table('editor_projects')->where('id', $ordered->project_id)->where('user_id', $owner->user)->exists()) {
                    return 'design';
                }
                $item = json_decode($ordered->design, true, flags: JSON_THROW_ON_ERROR);
                $key = self::designKey($item);
                $label = fn () => $this->designLabel($item);
            } else {
                $new->design = $new->project_id = $new->print_revision = null;
                $key = '';
                $label = fn () => $this->readyLabel((int) $ordered->product_id, (int) $ordered->variant_id);
            }
            $found = $this->inspect($new);
            if ($found['problem']) return $found['problem'] === 'design' ? 'design' : 'stopped';
            try {
                DB::transaction(fn () => $this->addLine($owner, $new, $key, $this->single($found), $label));
            } catch (CartError $error) {
                return $error->reason === 'stock' ? 'stock' : 'stopped';
            }

            return null;
        });
    }

    /**
     * What a kept design can be ordered as today: every combination of its product with the price of
     * one piece, or why none of them can (F-318).
     *
     * @return array{variants: list<array>, reason: ?string}
     */
    public function offers(array $item): array
    {
        if (empty($item['approved'])) return ['variants' => [], 'reason' => 'approval'];
        $model = ProductModel::where('slug', $item['slug'] ?? null)->first();
        if (!$model) return ['variants' => [], 'reason' => 'stopped'];
        $variants = [];
        $problems = [];
        foreach (Variant::where('product_model_id', $model->id)->where('is_active', true)
            ->where('selection_enabled', true)->orderBy('id')->get() as $variant) {
            $choice = ['variant' => $variant->id] + $item;
            $found = $this->inspect((object) ['variant_id' => $variant->id, 'product_id' => null,
                'design' => json_encode($choice, JSON_THROW_ON_ERROR)]);
            if (!$found['problem'] && $found['source']->stock <= $found['source']->reserved_stock) $found['problem'] = 'stock';
            if ($found['problem']) {
                $problems[] = $found['problem'];
                continue;
            }
            $label = $this->designLabel($choice);
            $variants[] = ['id' => $variant->id, 'price' => $this->single($found), 'label' => $label];
        }
        // The most useful reason: a lost permission first, then stock, then "no longer sold".
        $reason = $variants ? null : (in_array('design', $problems, true) ? 'design'
            : (in_array('stock', $problems, true) ? 'stock' : 'stopped'));

        return compact('variants', 'reason');
    }

    /**
     * "Order" on a design of "my designs": one piece of the chosen colour and size at today's price.
     * Another combination gets its own kept copy, so the earlier orders keep theirs (F-317, F-318).
     */
    public function orderDesign(CartOwner $owner, string $project, int $variant, string $locale): array
    {
        $copies = [];
        try {
            return $this->locked($owner, function () use ($owner, $project, $variant, $locale, &$copies) {
                $this->sync($owner);
                $kept = DB::table('editor_projects')->where('id', $project)->where('user_id', $owner->user)
                    ->whereNotNull('kept_at')->lockForUpdate()->first();
                if (!$kept) throw new CartError('missing', 404);
                $item = json_decode($kept->snapshot, true, flags: JSON_THROW_ON_ERROR)['items'][0];
                if (empty($item['approved'])) throw new CartError('approval', 422);
                $model = ProductModel::where('slug', $item['slug'])->first();
                if (!$model?->variants()->whereKey($variant)->exists()) throw new CartError('stopped');
                // Edited since it was last printed: the files of today's version are written first.
                if ($kept->print_revision === null) $kept = $this->printed($kept, self::designKey($item));
                if ((int) $item['variant'] !== $variant) {
                    $item['variant'] = $variant;
                    $key = self::designKey($item);
                    $kept = DB::table('editor_projects')->where('user_id', $owner->user)->whereNotNull('kept_at')
                        ->where('design_key', $key)->whereNotNull('print_revision')->lockForUpdate()->first()
                        ?? $this->recolor($owner, $kept, $item, $key, $copies);
                }
                $key = self::designKey($item);
                $new = (object) ['variant_id' => $variant, 'product_id' => null, 'design' => json_encode($item, JSON_THROW_ON_ERROR),
                    'project_id' => $kept->id, 'print_revision' => $kept->print_revision];
                $found = $this->inspect($new);
                if ($found['problem']) throw new CartError($found['problem'] === 'design' ? 'design' : 'stopped');
                $line = $this->addLine($owner, $new, $key, $this->single($found), fn () => $this->designLabel($item));

                return $this->present($owner, $this->sync($owner), $locale) + ['line' => $line];
            });
        } catch (\Throwable $error) {
            foreach ($copies as $id) EditorProjects::disk()->deleteDirectory(EditorProjects::folder($id));
            throw $error;
        }
    }

    private function printed(object $project, string $key): object
    {
        try {
            return $this->reprint($project, $key);
        } catch (HttpException) {
            // The product changed since: the design has to be opened and confirmed again.
            throw new CartError('approval', 422);
        }
    }

    /** A kept copy of a design on another colour or size; the print files do not depend on either. */
    private function recolor(CartOwner $owner, object $source, array $item, string $key, array &$copies): object
    {
        $id = (string) Str::uuid();
        $copies[] = $id;
        $disk = EditorProjects::disk();
        $snapshot = ['current' => 0, 'area' => 0, 'items' => [$item], 'files' => []];
        foreach (EditorSnapshot::hashes($snapshot) as $hash) {
            $disk->copy(EditorProjects::folder($source->id)."/assets/$hash", EditorProjects::folder($id)."/assets/$hash");
        }
        foreach ($disk->files(EditorProjects::folder($source->id)."/print/$source->print_revision") as $file) {
            $disk->copy($file, EditorProjects::folder($id).'/print/1/'.basename($file));
        }
        DB::table('editor_projects')->insert([
            'id' => $id, 'user_id' => $owner->user, 'name' => $source->name,
            'snapshot' => json_encode($snapshot, JSON_THROW_ON_ERROR), 'revision' => 1, 'print_revision' => 1,
            'design_key' => $key, 'created_at' => now(), 'updated_at' => now(), 'kept_at' => now(), 'expires_at' => null,
        ]);

        return DB::table('editor_projects')->find($id);
    }

    private static function ownsDesign(?int $user, int $version): bool
    {
        return $user !== null && DB::table('design_job_versions as v')->join('design_jobs as j', 'j.id', 'v.job_id')
            ->join('orders as o', 'o.id', 'j.order_id')->where('v.id', $version)->where('o.user_id', $user)->exists();
    }

    /**
     * A basket the team fills for a manual order: the same checks and prices as the shop. It belongs to
     * a throwaway owner, so the customer's own cart is never touched. A null item gets a fresh line.
     *
     * @param object $new variant_id and product_id, or the saved design of the customer
     * @throws CartError stock, design or unavailable
     */
    public function put(CartOwner $owner, object $new, int $quantity): string
    {
        $new->design ??= null;
        $item = $new->design ? json_decode($new->design, true, flags: JSON_THROW_ON_ERROR) : null;
        $found = $this->inspect($new);
        if ($found['problem']) throw new CartError($found['problem'] === 'design' ? 'design' : 'unavailable');
        $pack = $new->pack_id ?? null;
        if ($pack && ($new->pack_urgent ?? false) && DesignPacks::rush() === null) throw new CartError('rush');
        $label = fn () => match (true) {
            $item !== null => $this->designLabel($item),
            $pack !== null => $this->designLabel(['variant' => $new->variant_id, 'pages' => []]),
            default => $this->readyLabel((int) $new->product_id, (int) $new->variant_id),
        };
        $key = $item ? self::designKey($item) : ($pack ? "pack:$pack" : '');
        $id = $this->addLine($owner, $new, $key, $this->single($found), $label);
        if ($quantity > 1) DB::table('cart_lines')->where('id', $id)->increment('quantity', $quantity - 1);

        return $id;
    }

    public function setQuantity(CartOwner $owner, string $id, int $quantity, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $id, $quantity, $locale) {
            $state = $this->sync($owner);
            $line = $state->lines->firstWhere('id', $id);
            if (!$line) throw new CartError('expired', 410);
            $changes = ['quantity' => $quantity, 'price_changed' => false, 'stock_reduced' => false];
            if ($quantity > $line->quantity) {
                if ($line->problem) throw new CartError('unavailable');
                if ($quantity > $line->max) throw new CartError('stock');
                // Adding renews the line; a reservation is never extended.
                if (!$state->reservation) $changes['expires_at'] = now()->addMinutes(self::LINE_MINUTES);
            }
            DB::table('cart_lines')->where('id', $id)->update($changes);

            return $this->present($owner, $this->sync($owner), $locale);
        });
    }

    public function remove(CartOwner $owner, ?string $id, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $id, $locale) {
            foreach ($owner->lines()->whereNull('removed_at')->when($id, fn ($q) => $q->where('id', $id))->get() as $line) {
                $this->drop($line, 'removed');
            }

            return $this->present($owner, $this->sync($owner), $locale);
        });
    }

    /** "Undo" keeps the old deadline; "add again" after the deadline starts a new one. */
    public function restore(CartOwner $owner, ?string $id, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $id, $locale) {
            $this->sync($owner);
            $removed = $owner->lines()->whereNotNull('removed_at')
                ->when($id, fn ($q) => $q->where('id', $id), fn ($q) => $q->where('removed_reason', '!=', 'removed'))
                ->orderBy('added_at')->get();
            if ($id && $removed->isEmpty()) throw new CartError('expired', 410);
            $failed = 0;
            foreach ($removed as $line) {
                try {
                    DB::transaction(fn () => $this->bringBack($owner, $line));
                } catch (CartError $error) {
                    if ($id) throw $error;
                    $failed++;
                }
            }

            return $this->present($owner, $this->sync($owner), $locale) + ['failed' => $failed];
        });
    }

    public function dismiss(CartOwner $owner, string $id, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $id, $locale) {
            $owner->lines()->where('id', $id)->whereNotNull('removed_at')->delete();

            return $this->present($owner, $this->sync($owner), $locale);
        });
    }

    /** Signing in joins the guest cart: quantities add up and the later deadline stays (F-065). */
    public function merge(CartOwner $owner, CartOwner $guest, string $locale): array
    {
        return $this->locked($owner, fn () => $this->locked($guest, function () use ($owner, $guest, $locale) {
            $reservation = $this->reservation($owner);
            foreach ($guest->lines()->orderBy('added_at')->get() as $line) {
                $mine = $line->removed_at ? null : $this->same($owner, $line);
                if ($mine) {
                    DB::table('cart_lines')->where('id', $mine->id)->update([
                        'quantity' => $mine->quantity + $line->quantity,
                        'expires_at' => $reservation?->expires_at ?? max($mine->expires_at, $line->expires_at),
                    ]);
                    DB::table('cart_lines')->where('id', $line->id)->delete();
                } else {
                    DB::table('cart_lines')->where('id', $line->id)->update(['user_id' => $owner->user, 'guest_hash' => null]
                        + ($reservation && !$line->removed_at ? ['expires_at' => $reservation->expires_at] : []));
                }
            }

            return $this->present($owner, $this->sync($owner), $locale);
        }));
    }

    /** Entering shipping holds the stock for one shared period (F-238). */
    public function reserve(CartOwner $owner, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $locale) {
            $state = $this->sync($owner);
            $blocked = match (true) {
                $state->lines->isEmpty() => 'empty',
                $state->lines->contains(fn ($line) => $line->problem !== null) => 'blocked',
                $state->changed => 'changed',
                default => null,
            };
            // Returned instead of thrown, so lowered quantities stay saved.
            if ($blocked) return $this->present($owner, $state, $locale) + ['refused' => $blocked];
            if (!$state->reservation) {
                $minutes = (int) MarketplaceSettings::read()['values']['reservation_minutes'];
                $ends = now()->addMinutes(max(1, $minutes));
                DB::table('cart_reservations')->insert(['user_id' => $owner->user, 'expires_at' => $ends]);
                $owner->lines()->whereNull('removed_at')->update(['expires_at' => $ends]);
                $state = $this->sync($owner);
            }

            return $this->present($owner, $state, $locale);
        });
    }

    /**
     * Adds confirmed products of a draft. Each one moves to "my designs"; the others stay in the draft
     * with their deadline (F-175, F-216).
     *
     * @param array<int, int> $expected unit price the buyer saw, by item position
     */
    public function addDesigns(CartOwner $owner, string $project, int $revision, array $expected, string $locale): array
    {
        $copies = [];
        try {
            return $this->locked($owner, function () use ($owner, $project, $revision, $expected, $locale, &$copies) {
                $this->sync($owner);
                // A kept design can be added again, for example after its line expired during an edit.
                $draft = DB::table('editor_projects')->where('id', $project)->where('user_id', $owner->user)
                    ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))->lockForUpdate()->first();
                if (!$draft) throw new CartError('missing', 404);
                if ((int) $draft->revision !== $revision) throw new CartError('conflict');
                $snapshot = json_decode($draft->snapshot, true, flags: JSON_THROW_ON_ERROR);
                $lines = [];
                foreach ($expected as $index => $price) {
                    $item = $snapshot['items'][$index] ?? null;
                    if (!$item || empty($item['approved'])) throw new CartError('approval', 422);
                    $key = self::designKey($item);
                    $kept = DB::table('editor_projects')->where('user_id', $owner->user)->whereNotNull('kept_at')
                        ->where('design_key', $key)->whereNotNull('print_revision')->lockForUpdate()->first()
                        ?? ($draft->kept_at ? $this->reprint($draft, $key) : $this->keep($owner, $draft, $item, $key, $copies));
                    $new = (object) ['variant_id' => $item['variant'], 'product_id' => null, 'design' => json_encode($item, JSON_THROW_ON_ERROR),
                        'project_id' => $kept->id, 'print_revision' => $kept->print_revision];
                    $lines[$index] = $this->addLine($owner, $new, $key, $price, fn () => $this->designLabel($item));
                }
                $rest = $draft->kept_at ? [] : array_values(array_diff_key($snapshot['items'], $expected));
                if ($rest) {
                    DB::table('editor_projects')->where('id', $draft->id)->update([
                        'snapshot' => json_encode(['current' => 0, 'area' => 0, 'items' => $rest] + $snapshot, JSON_THROW_ON_ERROR),
                        'revision' => $draft->revision + 1, 'print_revision' => null,
                    ]);
                } elseif (!$draft->kept_at) {
                    EditorProjects::remove($draft);
                }

                return $this->present($owner, $this->sync($owner), $locale)
                    + ['added' => array_values($lines), 'draft' => $rest ? $draft->id : null];
            });
        } catch (\Throwable $error) {
            foreach ($copies as $id) EditorProjects::disk()->deleteDirectory(EditorProjects::folder($id));
            throw $error;
        }
    }

    /** "Update cart" after editing the design of one line. */
    public function updateDesign(CartOwner $owner, string $id, int $revision, int $expected, string $locale): array
    {
        return $this->locked($owner, function () use ($owner, $id, $revision, $expected, $locale) {
            $state = $this->sync($owner);
            $line = $state->lines->firstWhere('id', $id);
            // The deadline ended while editing: the buyer adds it again as a new line.
            if (!$line) throw new CartError('expired', 410);
            $project = DB::table('editor_projects')->where('id', $line->project_id)->where('user_id', $owner->user)->lockForUpdate()->first();
            if (!$project) throw new CartError('missing', 404);
            if ((int) $project->revision !== $revision) throw new CartError('conflict');
            $item = json_decode($project->snapshot, true, flags: JSON_THROW_ON_ERROR)['items'][0];
            if (empty($item['approved'])) throw new CartError('approval', 422);
            (new PrintComposer)->render($project, 0, checkStock: false);
            $key = self::designKey($item);
            DB::table('editor_projects')->where('id', $project->id)->update(['print_revision' => $project->revision, 'design_key' => $key]);

            $new = (object) ['variant_id' => $item['variant'], 'product_id' => null, 'design' => json_encode($item, JSON_THROW_ON_ERROR)];
            $found = $this->inspect($new);
            if ($found['problem']) throw new CartError($found['problem'] === 'design' ? 'design' : 'unavailable');
            $price = $this->single($found);
            if ($price !== $expected) throw new CartError('price', 409, ['price' => $price]);
            DB::table('cart_lines')->where('id', $id)->update([
                'variant_id' => $item['variant'], 'design' => $new->design, 'design_key' => $key,
                'print_revision' => $project->revision, 'seen_price' => $price, 'price_changed' => false,
                'label' => json_encode($this->designLabel($item), JSON_THROW_ON_ERROR),
            ]);
            $after = $this->sync($owner)->lines->firstWhere('id', $id);
            if ($after->problem === 'sold_out' || $after->quantity < $line->quantity) throw new CartError('stock');

            return $this->present($owner, $this->sync($owner), $locale) + ['line' => $id];
        });
    }

    private function addLine(CartOwner $owner, object $new, string $key, int $expected, Closure $label): string
    {
        // The raw-model editor takes the same lock before changing availability or inventory.
        $sourceId = $this->sourceId((int) $new->variant_id);
        $modelId = Variant::whereKey($sourceId)->value('product_model_id');
        $model = ProductModel::lockForUpdate()->find($modelId);
        if (!$model || ($model->raw_status !== null && $model->raw_status !== 'published')) {
            throw new CartError('unavailable');
        }
        $found = $this->inspect($new);
        if ($found['problem']) throw new CartError($found['problem'] === 'design' ? 'design' : 'unavailable');
        $source = $found['source'];
        $taken = $owner->lines()->whereNull('removed_at')->get()
            ->filter(fn ($line) => $this->sourceId((int) $line->variant_id) === $source->id);
        if ($source->stock - $source->reserved_stock + $taken->sum('held') - $taken->sum('quantity') < 1) {
            throw new CartError('stock');
        }
        $price = $this->single($found);
        if ($price !== $expected) throw new CartError('price', 409, ['price' => $price]);

        $new->design_key = $key;
        $reservation = $this->reservation($owner);
        $expires = $reservation?->expires_at ?? now()->addMinutes(self::LINE_MINUTES);
        if ($existing = $this->same($owner, $new)) {
            DB::table('cart_lines')->where('id', $existing->id)->update([
                'quantity' => $existing->quantity + 1, 'expires_at' => $expires, 'seen_price' => $price,
                'price_changed' => false, 'stock_reduced' => false,
            ]);

            return $existing->id;
        }
        $id = (string) Str::uuid();
        DB::table('cart_lines')->insert($owner->columns() + [
            'id' => $id, 'variant_id' => $new->variant_id, 'product_id' => $new->product_id,
            'project_id' => $new->project_id ?? null, 'design_key' => $key, 'design' => $new->design,
            'print_revision' => $new->print_revision ?? null, 'label' => json_encode($label(), JSON_THROW_ON_ERROR),
            'quantity' => 1, 'seen_price' => $price, 'added_at' => now(), 'expires_at' => $expires,
            'pack_id' => $new->pack_id ?? null, 'pack_urgent' => $new->pack_urgent ?? false,
            'design_version_id' => $new->design_version_id ?? null,
            'seen_pack' => isset($found['pack']) ? $found['pack']->price_toman + (($new->pack_urgent ?? false) ? DesignPacks::rush() : 0) : 0,
        ]);

        return $id;
    }

    private function reprint(object $project, string $key): object
    {
        (new PrintComposer)->render($project, 0, checkStock: false);
        DB::table('editor_projects')->where('id', $project->id)->update(['print_revision' => $project->revision, 'design_key' => $key]);

        return DB::table('editor_projects')->find($project->id);
    }

    /** A permanent copy of one confirmed product, with its own files and print output. */
    private function keep(CartOwner $owner, object $draft, array $item, string $key, array &$copies): object
    {
        $id = (string) Str::uuid();
        $copies[] = $id;
        $disk = EditorProjects::disk();
        $snapshot = ['current' => 0, 'area' => 0, 'items' => [$item], 'files' => []];
        foreach (EditorSnapshot::hashes($snapshot) as $hash) {
            $disk->copy(EditorProjects::folder($draft->id)."/assets/$hash", EditorProjects::folder($id)."/assets/$hash");
        }
        DB::table('editor_projects')->insert([
            'id' => $id, 'user_id' => $owner->user, 'name' => $item['name'] ?: $draft->name,
            'snapshot' => json_encode($snapshot, JSON_THROW_ON_ERROR), 'revision' => 1, 'design_key' => $key,
            'created_at' => now(), 'updated_at' => now(), 'kept_at' => now(), 'expires_at' => null,
        ]);
        (new PrintComposer)->render(DB::table('editor_projects')->find($id), 0, checkStock: false);
        DB::table('editor_projects')->where('id', $id)->update(['print_revision' => 1]);

        return DB::table('editor_projects')->find($id);
    }

    public static function designKey(array $item): string
    {
        $pages = array_map(fn ($page) => array_map(
            fn ($layer) => array_diff_key($layer, array_flip(['id', 'name', 'locked', 'pixelWidth', 'pixelHeight'])), $page,
        ), $item['pages']);

        return hash('sha256', json_encode([$item['slug'], $item['variant'], $pages], JSON_THROW_ON_ERROR));
    }

    private function bringBack(CartOwner $owner, object $line): void
    {
        $reservation = $this->reservation($owner);
        $undo = $line->removed_reason === 'removed' && Carbon::parse($line->expires_at)->isFuture();
        $expires = $reservation?->expires_at ?? ($undo ? $line->expires_at : now()->addMinutes(self::LINE_MINUTES));
        if ($same = $this->same($owner, $line)) {
            DB::table('cart_lines')->where('id', $same->id)->update(['quantity' => $same->quantity + $line->quantity, 'expires_at' => $expires]);
            DB::table('cart_lines')->where('id', $line->id)->delete();

            return;
        }
        DB::table('cart_lines')->where('id', $line->id)->update([
            'removed_at' => null, 'removed_reason' => null, 'expires_at' => $expires, 'stock_reduced' => false,
        ]);
        if ($line->removed_reason === 'removed') return;
        if ($this->sync($owner)->lines->firstWhere('id', $line->id)?->problem) throw new CartError('stock');
    }

    private function drop(object $line, string $reason): void
    {
        $this->hold($line, 0, null);
        DB::table('cart_lines')->where('id', $line->id)->update(['removed_at' => now(), 'removed_reason' => $reason]);
    }

    /** Moves the reserved stock of a line to the wanted amount. */
    private function hold(object $line, int $wanted, ?int $source): void
    {
        try {
            if ($line->held && ($line->held_variant_id != $source || $line->held > $wanted)) {
                $release = $line->held_variant_id != $source ? $line->held : $line->held - $wanted;
                $this->inventory->changeReservation((int) $line->held_variant_id, -$release);
                $line->held -= $release;
            }
            if ($wanted > $line->held) {
                $this->inventory->changeReservation($source, $wanted - $line->held);
                $line->held = $wanted;
                $line->held_variant_id = $source;
            }
        } catch (ValidationException) {
            throw new CartError('stock');
        }
        DB::table('cart_lines')->where('id', $line->id)->update(['held' => $line->held, 'held_variant_id' => $line->held ? $line->held_variant_id : null]);
    }

    private function sourceId(int $variant): int
    {
        return (int) (DB::table('catalog_variants')->where('id', $variant)->value('source_variant_id') ?? $variant);
    }

    private function same(CartOwner $owner, object $line): ?object
    {
        return $owner->lines()->whereNull('removed_at')->where('variant_id', $line->variant_id)
            ->where('design_key', $line->design_key)->where('product_id', $line->product_id)
            ->where('id', '!=', $line->id ?? '')->first();
    }

    private function reservation(CartOwner $owner): ?object
    {
        return $owner->user ? DB::table('cart_reservations')->where('user_id', $owner->user)->where('expires_at', '>', now())->first() : null;
    }

    /** Whether a combination can still be sold, and the price row for one unit of it. */
    private function inspect(object $line): array
    {
        $result = ['problem' => 'stopped', 'source' => null, 'row' => null, 'discount' => 0, 'pack' => null];
        $variant = Variant::with('productModel')->whereKey($line->variant_id)->where('is_active', true)->where('selection_enabled', true)->first();
        if (!$variant) return $result;
        $source = $variant->source_variant_id
            ? Variant::with('productModel')->whereKey($variant->source_variant_id)->where('is_active', true)->where('selection_enabled', true)->first()
            : $variant;
        $model = $source?->productModel;
        if (!$model) return $result;
        $result['source'] = $source;
        if ($model->raw_status !== null && ($model->raw_status !== 'published'
            || !DB::table('catalog_categories')->where('id', $model->category_id)->where('is_active', true)->exists())) {
            return $result;
        }
        if (!$model->price_ready) return ['problem' => 'price'] + $result;

        $product = null;
        $areas = null;
        $designs = [];
        if ($line->design_version_id ?? null) {
            if ($variant->source_variant_id || $model->raw_status !== 'published') return $result;
            // Only while this version is still the approved one of a paid order.
            $job = DB::table('design_jobs as j')->join('orders as o', 'o.id', 'j.order_id')
                ->where('j.approved_version_id', $line->design_version_id)->where('j.model_id', $model->id)
                ->whereIn('o.status', OrderWorkflow::STATUSES)->first(['j.places']);
            if (!$job) return ['problem' => 'design'] + $result;
            $areas = json_decode($job->places, true);
        } elseif ($line->pack_id ?? null) {
            if ($variant->source_variant_id || $model->raw_status !== 'published') return $result;
            $pack = DesignPacks::find((int) $line->pack_id, $model);
            if (!$pack) return ['problem' => 'pack'] + $result;
            $result['pack'] = $pack;
            $areas = [];
        } elseif ($line->product_id) {
            $discount = OrderRows::discount($line->product_id, $variant->id, false);
            if ($discount === null) return $result;
            $product = DB::table('products')->find($line->product_id);
            $result['discount'] = $discount;
        } else {
            if ($variant->source_variant_id || $model->raw_status !== 'published') return $result;
            $item = json_decode($line->design, true, flags: JSON_THROW_ON_ERROR);
            $areas = array_keys(array_filter($item['pages']));
            foreach ($item['pages'] as $page) $designs = array_merge($designs, array_filter(array_column($page, 'design')));
            $designs = array_values(array_unique($designs));
            foreach ($designs as $design) {
                if (!DesignPages::allowed($design, $model->id)) return ['problem' => 'design'] + $result;
            }
        }
        $row = $this->orders->row($model, $source, $product, 1, $areas, $designs);
        if (!$row) return ['problem' => 'design'] + $result;
        // The pack includes printing, so no print tariff is charged (D-01, D-04).
        if ($result['pack']) $row['pack'] = true;

        return ['problem' => null, 'row' => $row] + $result;
    }

    /** The unit price of one piece after discount; quantity tiers are not part of it. */
    private function single(array $found): int
    {
        return ListingPrice::finalToman($this->engine->quote([$found['row']])['total'], 0, $found['discount']);
    }

    /** Brings every live line up to date with stock, price and reservation. */
    private function sync(CartOwner $owner): object
    {
        $reservation = $this->reservation($owner);
        $lines = $owner->lines()->whereNull('removed_at')->orderBy('added_at')->orderBy('id')->lockForUpdate()->get();
        $found = [];
        foreach ($lines as $line) $found[$line->id] = $this->inspect($line);
        $mine = [];
        foreach ($lines as $line) {
            if ($line->held) $mine[$line->held_variant_id] = ($mine[$line->held_variant_id] ?? 0) + $line->held;
        }

        $taken = [];
        $changed = false;
        foreach ($lines as $line) {
            $line->problem = $found[$line->id]['problem'];
            $line->max = 0;
            if ($line->problem) continue;
            $source = $found[$line->id]['source'];
            $left = $source->stock - $source->reserved_stock + ($mine[$source->id] ?? 0) - ($taken[$source->id] ?? 0);
            if ($left < 1) {
                $line->problem = 'sold_out';
                continue;
            }
            if ($line->quantity > $left) {
                $line->quantity = $left;
                $line->stock_reduced = true;
                $changed = true;
            }
            $taken[$source->id] = ($taken[$source->id] ?? 0) + $line->quantity;
        }

        $rows = $priced = [];
        foreach ($lines as $line) {
            if ($line->problem) continue;
            $source = $found[$line->id]['source'];
            $line->max = $line->quantity + $source->stock - $source->reserved_stock + ($mine[$source->id] ?? 0) - $taken[$source->id];
            $rows[] = ['quantity' => (int) $line->quantity] + $found[$line->id]['row'];
            $priced[] = $line;
        }

        $quote = $rows ? $this->engine->quote($rows) : ['lines' => []];
        foreach ($priced as $i => $line) {
            $amounts = $quote['lines'][$i];
            $discount = $found[$line->id]['discount'];
            $single = $this->engine->quote([$found[$line->id]['row']])['total'];
            $price = ListingPrice::finalToman($single, 0, $discount);
            if ($price !== (int) $line->seen_price) {
                $line->price_changed = true;
                $line->seen_price = $price;
            }
            $line->amounts = [
                'unit' => ListingPrice::finalToman($amounts['unit'], 0, $discount),
                'total' => ListingPrice::finalToman($amounts['total'], 0, $discount),
                'original_unit' => $amounts['unit'], 'original_total' => $amounts['total'], 'display' => $amounts['display'],
                'saving_percent' => $single ? round(100 * ($single - $amounts['unit']) / $single, 1) : 0,
            ];
            // Kept with the order, so a later price change never rewrites a paid amount.
            $line->pricing = [
                'source_variant' => $found[$line->id]['source']->id,
                'revision' => (int) $found[$line->id]['source']->productModel->price_revision,
                'discount' => $discount, 'row' => $found[$line->id]['row'],
                'exact' => $amounts['exact'], 'net' => $amounts['net'],
            ];
            // Product discounts lower the goods and printing parts; the designer's net share is fixed (D-19).
            $count = (int) $line->quantity;
            $left = fn (BigRational $value) => (string) $value->multipliedBy($count)->multipliedBy(100 - $discount)->dividedBy(100)->simplified();
            $print = BigRational::of($amounts['print']);
            $line->basis = [
                'category' => $found[$line->id]['source']->productModel->category_id,
                'raw' => $left(BigRational::of($amounts['exact']['production'])->minus($print)),
                'print' => $left($print),
                'design' => (string) BigRational::of($amounts['exact']['design'])->multipliedBy($count)->simplified(),
                'total' => $line->amounts['total'],
            ];
        }

        $this->packs($lines, $priced, $found);

        // Releases go first, so one line can use what another one gave back.
        $wanted = fn ($line) => $reservation && !$line->problem ? (int) $line->quantity : 0;
        foreach ($lines->sortBy(fn ($line) => $wanted($line) - $line->held) as $line) {
            $this->hold($line, $wanted($line), $found[$line->id]['source']?->id);
            DB::table('cart_lines')->where('id', $line->id)->update([
                'quantity' => $line->quantity, 'stock_reduced' => $line->stock_reduced,
                'price_changed' => $line->price_changed, 'seen_price' => $line->seen_price,
                'pack_urgent' => $line->pack_urgent, 'seen_pack' => $line->seen_pack,
            ]);
        }

        return (object) ['lines' => $lines, 'reservation' => $reservation, 'changed' => $changed];
    }

    /** Gives every priced pack line the pack it shares with the other lines of its model (D-04). */
    private function packs(Collection $lines, array $priced, array $found): void
    {
        foreach ($lines as $line) $line->pack = null;
        $rush = DesignPacks::rush();
        $urgent = [];
        foreach ($priced as $line) {
            if (!$line->pack_id) continue;
            $key = $found[$line->id]['source']->product_model_id.':'.$line->pack_id;
            $urgent[$key] = ($urgent[$key] ?? false) || $line->pack_urgent;
        }
        foreach ($priced as $line) {
            if (!$line->pack_id) continue;
            $model = (int) $found[$line->id]['source']->product_model_id;
            $key = $model.':'.$line->pack_id;
            $row = $found[$line->id]['pack'];
            // A tariff that was withdrawn takes the hurry off and says the price changed.
            $line->pack_urgent = $urgent[$key] && $rush !== null;
            $fee = $line->pack_urgent ? $rush : 0;
            $seen = (int) $row->price_toman + $fee;
            if ($seen !== (int) $line->seen_pack) {
                $line->price_changed = true;
                $line->seen_pack = $seen;
            }
            $line->pack = ['key' => $key, 'model' => $model, 'row' => $row, 'price' => (int) $row->price_toman,
                'urgent' => $line->pack_urgent, 'fee' => $fee, 'rush' => $rush];
            $line->pricing['pack'] = ['key' => $key, 'id' => (int) $row->id];
        }
    }

    private function present(CartOwner $owner, object $state, string $locale): array
    {
        $text = function (object $line) use ($locale) {
            $label = json_decode($line->label, true);

            return ($label[$locale] ?? $label['fa']) + ['image' => $label['image'], 'frame' => $label['frame'] ?? null];
        };
        $time = fn (string $value) => Carbon::parse($value)->toIso8601ZuluString();
        $lines = $state->lines->map(function ($line) use ($text, $time) {
            $design = $line->design ? json_decode($line->design, true) : null;
            $pages = [];
            foreach ($design['pages'] ?? [] as $index => $layers) {
                if ($layers) $pages[] = ['index' => $index, 'name' => $design['areas'][$index]['name'] ?? ''];
            }

            return $text($line) + [
                'id' => $line->id, 'kind' => $design ? 'design' : ($line->pack_id ? 'pack' : ($line->design_version_id ? 'private' : 'ready')), 'product_id' => $line->product_id,
                'pack_key' => $line->pack['key'] ?? null,
                'variant_id' => (int) $line->variant_id, 'project_id' => $line->project_id, 'pages' => $pages,
                'quantity' => (int) $line->quantity, 'max' => (int) $line->max, 'problem' => $line->problem,
                'price_changed' => (bool) $line->price_changed, 'stock_reduced' => (bool) $line->stock_reduced,
                'expires_at' => $time($line->expires_at),
            ] + ($line->amounts ?? []);
        })->values();
        $removed = $owner->lines()->whereNotNull('removed_at')->where('removed_reason', '!=', 'removed')->orderBy('added_at')->get()
            ->map(fn ($line) => $text($line) + [
                'id' => $line->id, 'reason' => $line->removed_reason, 'quantity' => (int) $line->quantity,
            ])->values();
        $priced = $lines->filter(fn ($line) => $line['problem'] === null);
        // One entry per pack, however many lines share it.
        $packs = $state->lines->filter(fn ($line) => $line->problem === null && $line->pack)->unique(fn ($line) => $line->pack['key'])
            ->map(fn ($line) => DesignPacks::present($line->pack['row'], $locale) + [
                'key' => $line->pack['key'], 'line' => $line->id, 'urgent' => $line->pack['urgent'],
                'urgent_fee' => $line->pack['fee'], 'rush' => $line->pack['rush'],
                'product' => $text($line)['name'],
            ])->values();
        $goods = (int) $priced->sum('total');

        return [
            'lines' => $lines->all(),
            'removed' => $removed->all(),
            'count' => (int) $lines->sum('quantity'),
            'summary' => [
                'quantity' => (int) $priced->sum('quantity'),
                'original' => (int) $priced->sum('original_total'),
                'discount' => (int) ($priced->sum('original_total') - $priced->sum('total')),
                'total' => $goods,
                'packs' => (int) $packs->sum('price'),
                'urgent' => (int) $packs->sum('urgent_fee'),
                // Goods, packs and urgency; shipping comes on the next page.
                'payable' => $goods + (int) $packs->sum('price') + (int) $packs->sum('urgent_fee'),
            ],
            'packs' => $packs->all(),
            'reservation' => $state->reservation ? ['expires_at' => $time($state->reservation->expires_at)] : null,
            'now' => now()->toIso8601ZuluString(),
        ];
    }

    private function readyLabel(int $product, int $variant): array
    {
        $label = [];
        foreach (['fa', 'en'] as $locale) {
            $content = new ContentLocale($locale);
            $row = ProductOffer::query($content, variantId: $variant)->where('products.id', $product)->first();
            if (!$row) continue;
            $option = ProductOffer::variants($product, $content)->firstWhere('id', $variant);
            $label[$locale] = ['name' => $row->title ?: $row->name, 'slug' => $row->slug,
                'color' => $option?->color, 'size' => $option?->size, 'model' => $option?->model,
                'color_key' => $option?->color_key ?? ProductPage::colorKey(DB::table('catalog_variants')->where('id', $variant)->value('color')),
                'size_key' => ProductPage::sizeKey(DB::table('catalog_variants')->where('id', $variant)->value('size'))];
            $label['image'] ??= $row->main_image_url;
        }
        if (!isset($label['fa']) && !isset($label['en'])) throw new CartError('unavailable');

        return $label + ['fa' => $label['en'] ?? null];
    }

    private function designLabel(array $item): array
    {
        $variant = Variant::findOrFail($item['variant']);
        $model = ProductModel::findOrFail($variant->product_model_id);
        $names = DB::table('catalog_raw_model_translations')->where('product_model_id', $model->id)->pluck('name', 'locale');
        $texts = DB::table('content_translations')->where('variant_id', $variant->id)->get(['locale', 'color', 'size', 'model'])->keyBy('locale');
        $color = $variant->color_key ?? ProductPage::colorKey($variant->color);
        $colors = collect(CatalogVariantOptions::choices('color'))->firstWhere('key', $color)['labels'] ?? [];
        $label = [];
        foreach (['fa', 'en'] as $locale) {
            $label[$locale] = ['name' => $names[$locale] ?? $model->name, 'slug' => $model->slug,
                'color' => $texts->get($locale)?->color ?? $colors[$locale] ?? $variant->color, 'size' => $texts->get($locale)?->size ?? $variant->size,
                'model' => $texts->get($locale)?->model ?? $variant->model, 'color_key' => $color, 'size_key' => ProductPage::sizeKey($variant->size)];
        }
        // The picture of the first printed side, so the design can be laid on it.
        $page = array_key_first(array_filter($item['pages'])) ?? 0;
        $detail = $model->raw_settings['area_details'][$page] ?? [];
        $photos = \Modules\Catalog\Http\Controllers\RawCatalogController::photoRows([$model->id]);
        $front = \Modules\Catalog\Http\Controllers\RawCatalogController::defaultPhoto($photos->where('color_key', $color))
            ?? \Modules\Catalog\Http\Controllers\RawCatalogController::defaultPhoto($photos);
        $image = $front?->url;
        if (($detail['side'] ?? 'front') !== 'front') {
            $side = collect($model->raw_settings['extra_photos'] ?? [])
                ->first(fn ($photo) => $photo['color_key'] === $color && $photo['side'] === $detail['side']);
            $image = $side ? \Modules\Media\Models\Media::find($side['media_id'])?->url : null;
        }

        return $label + ['image' => $image, 'frame' => $detail['frame'] ?? null];
    }

    /** One action at a time per cart, so a double click cannot make two lines. */
    private function locked(CartOwner $owner, Closure $action): mixed
    {
        return $this->exclusive($owner, fn () => DB::transaction($action, 3));
    }
}
