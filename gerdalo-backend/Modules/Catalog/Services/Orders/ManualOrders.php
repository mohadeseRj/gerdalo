<?php

namespace Modules\Catalog\Services\Orders;

use App\Services\ContentLocale;
use App\Services\MarketplaceSettings;
use App\Support\InputText;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\CartOwner;
use Modules\Catalog\Services\DesignPacks;
use Modules\Catalog\Services\ProductOffer;
use Modules\Catalog\Services\SalesStop;
use Modules\Catalog\Services\Shipping;
use Modules\Log\Services\LogService;
use Modules\Users\Models\MarketplaceAddress;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Modules\Users\Support\AddressInput;
use Modules\Users\Support\MarketplaceIdentity;

/**
 * A phone, walk-in or social network order written by the team (F-380). Goods, prices, stock and
 * delivery go through the same services as the shop; the team never signs in as the customer.
 */
final class ManualOrders
{
    public function __construct(
        private readonly Cart $cart,
        private readonly Shipping $shipping,
        private readonly OrderWriter $writer,
        private readonly OrderHold $hold,
        private readonly AddressInput $addresses,
    ) {}

    /** The link a customer pays through, without signing in (D-13). */
    public static function link(Order $order): string
    {
        return rtrim(config('app.frontend_url'), '/').($order->locale === 'en' ? '/en' : '')."/pay/$order->pay_token/";
    }

    /** @return list<array{id: int, name: string, phone: ?string}> buyers found by mobile number or name */
    public function customers(string $term): array
    {
        $term = InputText::normalize($term);
        if (mb_strlen($term) < 3) return [];
        $digits = preg_replace('/\D/', '', InputText::normalizeDigits($term));
        $like = '%'.addcslashes($term, '%_\\').'%';
        $query = User::query()->marketplace()->where('is_active', true);
        if (strlen($digits) >= 4 && preg_match('/^[\d\s+\-]+$/', InputText::normalizeDigits($term))) {
            $query->where('phone', 'like', '%'.ltrim($digits, '0').'%');
        } else {
            $parts = preg_split('/\s+/u', $term);
            foreach ($parts as $part) {
                $part = '%'.addcslashes($part, '%_\\').'%';
                $query->where(fn ($q) => $q->where('first_name', 'like', $part)->orWhere('last_name', 'like', $part)->orWhere('phone', 'like', $like));
            }
        }

        return $query->orderByDesc('id')->limit(10)->get()->map(fn (User $user) => [
            'id' => $user->id, 'name' => trim($user->first_name.' '.$user->last_name), 'phone' => $user->phone,
        ])->all();
    }

    /** What the order form needs about one customer; identity values themselves are not sent. */
    public function customer(int $id): array
    {
        $user = $this->buyer($id);

        return [
            'id' => $user->id, 'name' => trim($user->first_name.' '.$user->last_name), 'phone' => $user->phone,
            'missing' => Shipping::missingProfile($user),
            'addresses' => $user->marketplaceAddresses()->orderByDesc('is_default')->latest('id')->get()->map(fn ($address) => [
                'id' => $address->id, 'city_id' => (int) $address->city_id,
                'line' => $address->details['address_line'] ?? '',
                'recipient' => empty($address->details['recipient_is_other']) ? null : ($address->details['recipient_name'] ?? null),
            ])->all(),
            'designs' => DB::table('editor_projects')->where('user_id', $user->id)->whereNotNull('kept_at')->whereNotNull('print_revision')
                ->latest('updated_at')->limit(50)->get(['id', 'name'])->all(),
        ];
    }

    /** Ready products by name, with the combinations that can be sold now. */
    public function products(string $term): array
    {
        $term = InputText::normalize($term);
        if (mb_strlen($term) < 2) return [];
        $locale = new ContentLocale('fa');
        $like = '%'.addcslashes($term, '%_\\').'%';

        return ProductOffer::visibleIn($locale)->where(fn ($q) => $q->where('pt.name', 'like', $like)->orWhere('pt.title', 'like', $like))
            ->orderByDesc('products.id')->limit(10)->get(['products.id', 'pt.name', 'pt.title'])
            ->map(fn ($product) => [
                'id' => (int) $product->id, 'name' => $product->title ?: $product->name,
                'variants' => ProductOffer::variants((int) $product->id, $locale)->filter(fn ($variant) => $variant->is_purchasable)
                    ->map(fn ($variant) => [
                        'id' => (int) $variant->id, 'stock' => $variant->stock,
                        'label' => implode('، ', array_filter([$variant->color, $variant->size, $variant->model])) ?: $variant->sku,
                    ])->values(),
            ])->filter(fn ($product) => $product['variants']->isNotEmpty())->values()->all();
    }

    /** Price, stock and delivery of the order as it would be written now; nothing is saved. */
    public function review(array $data): array
    {
        DB::beginTransaction();
        try {
            $user = isset($data['customer_id']) ? $this->buyer((int) $data['customer_id']) : null;
            [$review] = $this->build($user, $data);

            return $review;
        } finally {
            DB::rollBack();
        }
    }

    /** "Make the payment link": the order waits for payment and its goods are reserved from now. */
    public function create(User $actor, array $data): Order
    {
        $quote = hash('sha256', "manual|$actor->id|{$data['key']}");
        $who = isset($data['customer_id']) ? 'u'.$data['customer_id'] : 'p'.$data['phone'];
        $variants = $this->stockVariants($data);

        // One request at a time for one customer, so a double click or a second tab makes one order.
        return Cache::lock("manual-order:$who", 30)->block(10, fn () => DB::transaction(function () use ($actor, $data, $quote, $variants) {
            $made = Order::where('manual', true)->where('quote', $quote)->first();
            if ($made) return $made;
            if (($stop = SalesStop::lockedMessage()) !== null) throw new CartError('sales_stopped', 409, ['message' => $stop]);
            // Locked before anything is read, so two orders for the last piece cannot both see it.
            Variant::whereIn('id', $variants)->orderBy('id')->lockForUpdate()->get();

            $user = isset($data['customer_id']) ? $this->buyer((int) $data['customer_id']) : $this->account($data['phone']);
            $this->complete($user, $data['identity'] ?? []);
            $address = $this->address($user, $data);
            [$review, $cart, $method, $owner] = $this->build($user, ['address_id' => $address->id] + $data);
            if ($review['problem']) throw new CartError($review['problem'], 409, ['review' => $review]);
            if ($review['payable'] !== (int) $data['expected']) throw new CartError('changed', 409, ['review' => $review]);
            if ($review['payable'] < 1) throw new CartError('free', 422);

            $minutes = max(1, (int) MarketplaceSettings::read()['values']['reservation_minutes']);
            $order = $this->writer->write($user, $address, $cart,
                ['method' => $method, 'date' => $review['date'], 'slot' => $review['slot']], null, $review['payable'],
                now()->addMinutes($minutes), $data['locale'] ?? 'fa',
                ['quote' => $quote, 'manual' => true, 'created_by' => $actor->id, 'pay_token' => Str::random(40)]);
            $this->hold->take($order->id);
            if ($method['kind'] === 'courier' && !$this->shipping->book($order->id, $method['id'], $review['date'], $review['slot'])) {
                throw new CartError('slot');
            }
            $owner->lines()->delete();
            DB::table('order_events')->insert([
                'order_id' => $order->id, 'actor_id' => $actor->id,
                'actor_name' => trim($actor->first_name.' '.$actor->last_name) ?: $actor->email,
                'type' => 'manual', 'to_status' => 'pending_payment', 'created_at' => now(),
            ]);
            LogService::audit($actor, 'orders', 'order.manual', ['customer' => $user->id, 'total' => $review['payable']], 'order', $order->id);

            return $order->refresh();
        }, 5));
    }

    /**
     * Fills a throwaway basket and prices it with the shop's own services.
     *
     * @return array{0: array, 1: array, 2: ?array, 3: CartOwner} review, cart, chosen method and the basket
     */
    private function build(?User $user, array $data): array
    {
        $owner = CartOwner::guest('manual:'.Str::uuid());
        $rows = [];
        $ids = [];
        foreach ($data['lines'] as $index => $line) {
            $rows[$index] = ['index' => $index, 'problem' => null];
            try {
                $ids[$this->cart->put($owner, $this->item($user, $line), (int) $line['quantity'])][] = $index;
            } catch (CartError $error) {
                $rows[$index]['problem'] = $error->reason;
            }
        }
        $cart = $this->cart->view($owner, 'fa', true);
        foreach ($cart['lines'] as $line) {
            foreach ($ids[$line['id']] ?? [] as $index) {
                $rows[$index] = [
                    'index' => $index, 'name' => $line['name'], 'color' => $line['color'], 'size' => $line['size'],
                    'quantity' => $line['quantity'], 'max' => $line['max'],
                    'unit' => $line['unit'] ?? null, 'total' => $line['total'] ?? null,
                    // Fewer pieces than asked for: the team is told instead of the number changing silently.
                    'problem' => $line['problem'] ? ($line['problem'] === 'sold_out' ? 'stock' : $line['problem'])
                        : ($line['stock_reduced'] ? 'stock' : null),
                ];
            }
        }

        $city = isset($data['address_id'])
            ? $user?->marketplaceAddresses()->find($data['address_id'])?->city_id
            : ($data['address']['city_id'] ?? null);
        $blocked = collect($rows)->contains(fn ($row) => $row['problem'] !== null);
        $methods = $city && $cart['lines'] ? $this->shipping->methods(0, $cart, (int) $city, 'fa') : [];
        $byId = array_column($methods, null, 'id');
        $method = $byId[$data['method_id'] ?? 0] ?? (count($methods) === 1 ? $methods[0] : null);
        $date = $slot = null;
        if ($method && $method['kind'] === 'courier' && isset($data['date'], $data['slot'])
            && $this->shipping->isOpen($method, $data['date'], $data['slot'])) {
            [$date, $slot] = [$data['date'], $data['slot']];
        }
        $goods = (int) $cart['summary']['total'];
        // Packs and urgency are final amounts next to the goods (D-04).
        $payable = (int) $cart['summary']['payable'];

        return [[
            'missing' => $user ? Shipping::missingProfile($user) : ['first_name', 'last_name', 'national_id', 'birth_date', 'gender', 'contact_email'],
            'lines' => array_values($rows),
            'original' => (int) $cart['summary']['original'], 'discount' => (int) $cart['summary']['discount'], 'goods' => $goods,
            'packs' => (int) $cart['summary']['packs'], 'urgent' => (int) $cart['summary']['urgent'],
            'rush' => DesignPacks::rush(),
            'methods' => $methods, 'method_id' => $method['id'] ?? null, 'date' => $date, 'slot' => $slot,
            'shipping' => $method['cost'] ?? null, 'payable' => $payable + (int) ($method['cost'] ?? 0),
            'problem' => match (true) {
                $blocked => 'blocked',
                !$city => 'address',
                !$method => 'method',
                $method['kind'] === 'courier' && !$date => 'slot',
                default => null,
            },
        ], $cart, $method, $owner];
    }

    /** Raw products by name that have an active design pack, with those packs (F-276, F-380). */
    public function packProducts(string $term): array
    {
        $term = InputText::normalize($term);
        if (mb_strlen($term) < 2) return [];
        $like = '%'.addcslashes($term, '%_\\').'%';

        return ProductModel::where('raw_status', 'published')->where('price_ready', true)->where('studio_generated', false)
            ->where('name', 'like', $like)->orderByDesc('id')->limit(20)->get()
            ->map(fn (ProductModel $model) => [
                'id' => $model->id, 'name' => $model->name,
                'packs' => array_map(fn ($pack) => DesignPacks::present($pack, 'fa'), DesignPacks::forModel($model)),
                'variants' => Variant::where('product_model_id', $model->id)->whereNull('source_variant_id')->where('is_active', true)
                    ->where('selection_enabled', true)->whereColumn('stock', '>', 'reserved_stock')->get()
                    ->map(fn ($variant) => [
                        'id' => $variant->id, 'stock' => $variant->stock - $variant->reserved_stock,
                        'label' => implode('، ', array_filter([$variant->color, $variant->size, $variant->model])) ?: $variant->sku,
                    ])->values(),
            ])->filter(fn ($model) => $model['packs'] && $model['variants']->isNotEmpty())->values()->all();
    }

    /** A ready product, a raw one with a design pack, or a design the customer saved before. */
    private function item(?User $user, array $line): object
    {
        if (!empty($line['pack_id'])) {
            return (object) ['variant_id' => (int) $line['variant_id'], 'product_id' => null,
                'pack_id' => (int) $line['pack_id'], 'pack_urgent' => !empty($line['urgent'])];
        }
        if (empty($line['project_id'])) {
            return (object) ['variant_id' => (int) $line['variant_id'], 'product_id' => (int) $line['product_id']];
        }
        $project = $user ? DB::table('editor_projects')->where('id', $line['project_id'])->where('user_id', $user->id)
            ->whereNotNull('kept_at')->whereNotNull('print_revision')->first() : null;
        if (!$project) throw new CartError('design');
        $item = json_decode($project->snapshot, true, flags: JSON_THROW_ON_ERROR)['items'][0];

        return (object) ['variant_id' => (int) $item['variant'], 'product_id' => null, 'design' => json_encode($item, JSON_THROW_ON_ERROR),
            'project_id' => $project->id, 'print_revision' => $project->print_revision];
    }

    /** @return list<int> the variants whose stock the lines would take */
    private function stockVariants(array $data): array
    {
        $ids = array_filter(array_column($data['lines'], 'variant_id'));
        foreach (array_filter(array_column($data['lines'], 'project_id')) as $project) {
            $snapshot = json_decode((string) DB::table('editor_projects')->where('id', $project)->value('snapshot'), true);
            $ids[] = $snapshot['items'][0]['variant'] ?? null;
        }

        return DB::table('catalog_variants')->whereIn('id', array_filter($ids))->get(['id', 'source_variant_id'])
            ->map(fn ($variant) => (int) ($variant->source_variant_id ?? $variant->id))->unique()->sort()->values()->all();
    }

    private function buyer(int $id): User
    {
        $user = User::query()->marketplace()->where('is_active', true)->find($id);
        if (!$user) throw ValidationException::withMessages(['customer_id' => 'حساب مشتری پیدا نشد یا غیرفعال است.']);

        return $user;
    }

    /** The account of a mobile number; a new one is a level one account, as after the SMS code (D-13). */
    private function account(string $phone): User
    {
        $mobile = substr($phone, 1);
        $matches = User::withTrashed()->whereIn('phone', [$phone, $mobile, "+98$mobile", "0098$mobile", "98$mobile"])
            ->lockForUpdate()->limit(2)->get();
        if ($matches->isNotEmpty()) {
            $user = $matches->first();
            if ($matches->count() > 1 || $user->trashed() || !$user->is_active
                || !in_array($user->type, [User::TYPE_CUSTOMER, User::TYPE_DESIGNER], true)) {
                throw ValidationException::withMessages(['phone' => 'برای این شماره نمی‌توان سفارش ثبت کرد.']);
            }

            return $user;
        }

        return User::query()->create([
            'first_name' => '', 'last_name' => '', 'phone' => $phone, 'password' => Hash::make(Str::random(64)),
            'type' => User::TYPE_CUSTOMER, 'user_type' => User::USER_TYPE_INFO, 'is_active' => true, 'phone_visible' => false,
        ]);
    }

    /** Only what the account still lacks is written; nothing the customer entered is changed (F-232). */
    private function complete(User $user, array $identity): void
    {
        $missing = Shipping::missingProfile($user);
        if (!$missing) return;
        if (is_string($identity['national_id'] ?? null)) $identity['national_id'] = InputText::number($identity['national_id']);
        foreach (['first_name', 'last_name'] as $field) {
            if (is_string($identity[$field] ?? null)) $identity[$field] = InputText::normalize($identity[$field]);
        }
        $rules = MarketplaceIdentity::RULES + [
            'birth_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'gender' => ['required', Rule::in(['female', 'male'])],
            'contact_email' => ['required', 'email', 'max:190'],
        ];
        $fields = Validator::make($identity, array_intersect_key($rules, array_flip($missing)), [
            'required' => 'این فیلد برای ثبت سفارش لازم است.',
        ])->validate();
        try {
            MarketplaceIdentity::apply($user, $fields);
        } catch (ValidationException $error) {
            if (isset($error->errors()['national_id'])) {
                throw ValidationException::withMessages(['national_id' => 'کد ملی نامعتبر است یا در حساب دیگری ثبت شده است.']);
            }
            throw $error;
        }
    }

    /** A saved address of the customer, or a new one that goes into their address book. */
    private function address(User $user, array $data): MarketplaceAddress
    {
        if (isset($data['address_id'])) {
            $found = $user->marketplaceAddresses()->find($data['address_id']);
            if (!$found) throw new CartError('address', 422);

            return $found;
        }
        [$location, $details] = $this->addresses->validate($data['address'] ?? []);
        $address = $user->marketplaceAddresses()->make();
        $address->fill($location + ['details' => $details, 'is_default' => !$user->marketplaceAddresses()->exists()])->save();

        return $address;
    }
}
