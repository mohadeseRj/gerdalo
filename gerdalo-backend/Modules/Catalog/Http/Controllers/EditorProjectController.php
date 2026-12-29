<?php

namespace Modules\Catalog\Http\Controllers;

use App\Exceptions\CodedError;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Services\EditorProjects as Projects;
use Modules\Catalog\Services\EditorSnapshot;
use Modules\Catalog\Services\PrintComposer;
use Modules\Catalog\Services\RasterImage;
use Modules\Users\Models\User;

final class EditorProjectController
{
    private function owner(Request $request, bool $required = true): ?User
    {
        $user = $request->user('api');
        abort_if(!$user && ($required || $request->bearerToken()), 401);
        abort_if($user && (!$user->is_active || !in_array($user->type, ['customer', 'designer'], true)), 403);
        return $user;
    }

    private function project(Request $request, string $id, bool $lock = false): object
    {
        $p = DB::table('editor_projects')->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->lockForUpdate($lock)->find($id);
        abort_unless($p, 404);
        if ($p->user_id) {
            abort_unless((int) $p->user_id === $this->owner($request)?->id, 404);
        } else {
            abort_unless(hash_equals($p->guest_hash, hash('sha256', $request->header('X-Editor-Key', ''))), 404);
        }
        return $p;
    }

    private function present(object $p): array
    {
        return [
            'id' => $p->id, 'name' => $p->name, 'revision' => $p->revision,
            'guest' => !$p->user_id, 'updated' => $p->updated_at, 'expires' => $p->expires_at, 'kept' => (bool) $p->kept_at,
            'snapshot' => json_decode($p->snapshot ?? 'null', true, flags: JSON_THROW_ON_ERROR),
            'printed' => $p->print_revision !== null,
        ];
    }

    public function index(Request $request)
    {
        $owner = $this->owner($request);
        $query = DB::table('editor_projects')->where('user_id', $owner->id);
        // "kept" lists the designs that moved to the cart; without it, the drafts.
        if ($request->boolean('kept')) $query->whereNotNull('kept_at');
        else $query->where('expires_at', '>', now());

        return response()->json($query->orderByDesc('updated_at')->get()->map(fn ($p) => $this->present($p)))
            ->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, string $id)
    {
        return response()->json($this->present($this->project($request, $id)))->header('Cache-Control', 'private, no-store');
    }

    /** The product a saved design is on, also after it stopped selling (with no stock). */
    public function model(Request $request, string $id, string $slug)
    {
        $snapshot = json_decode($this->project($request, $id)->snapshot ?? '[]', true);
        abort_unless(in_array($slug, array_column($snapshot['items'] ?? [], 'slug'), true), 404);

        return app(RawCatalogController::class)->editorModel($request, $slug, true);
    }

    private function start(?User $owner, string $name, ?string $key = null, ?string $snapshot = null): object
    {
        if ($owner) Projects::capacity($owner);
        $id = (string) Str::uuid();
        DB::table('editor_projects')->insert([
            'id' => $id, 'user_id' => $owner?->id, 'guest_hash' => $key ? hash('sha256', $key) : null,
            'name' => $name, 'snapshot' => $snapshot, 'revision' => $snapshot ? 1 : 0,
            'created_at' => now(), 'updated_at' => now(), 'expires_at' => $owner ? now()->addDays(5) : now()->addDay(),
        ]);
        return DB::table('editor_projects')->find($id);
    }

    public function create(Request $request)
    {
        $user = $this->owner($request, false);
        $data = $request->validate(['name' => 'required|string|max:100']);
        $key = $request->header('X-Editor-Key');
        abort_if(!$user && !preg_match('/^[a-f0-9]{64}$/D', $key ?? ''), 422);
        return DB::transaction(fn () => $this->present($this->start($user, $data['name'], $user ? null : $key)));
    }

    public function claim(Request $request, string $id)
    {
        $owner = $this->owner($request);
        return DB::transaction(function () use ($request, $owner, $id) {
            $p = $this->project($request, $id, true);
            if (!$p->user_id) {
                Projects::capacity($owner);
                Projects::renew($p, ['user_id' => $owner->id, 'guest_hash' => null]);
            }
            return $this->present(DB::table('editor_projects')->find($id));
        });
    }

    public function upload(Request $request, string $id, string $hash)
    {
        $this->project($request, $id);
        $bytes = $request->getContent();
        abort_if(strlen($bytes) > 30 * 1024 * 1024 || hash('sha256', $bytes) !== $hash, 422);
        $size = @getimagesizefromstring($bytes);
        abort_unless($size && isset(RasterImage::MIME_EXTENSIONS[$size['mime']]) && $size[0] * $size[1] <= 40000000, 422);
        DB::transaction(function () use ($request, $id, $hash, $bytes) {
            $this->project($request, $id, true);
            $folder = Projects::folder($id).'/assets';
            $disk = Projects::disk();
            if (!$disk->exists("$folder/$hash")) {
                abort_if(count($disk->files($folder)) >= 600, 422);
                $disk->put("$folder/$hash", $bytes);
            }
        });
        return response()->noContent();
    }

    public function asset(Request $request, string $id, string $hash)
    {
        $p = $this->project($request, $id);
        abort_unless(in_array($hash, EditorSnapshot::hashes(json_decode($p->snapshot ?? '[]', true)), true), 404);
        return $this->file(Projects::folder($id)."/assets/$hash");
    }

    private function file(string $path)
    {
        $disk = Projects::disk();
        abort_unless($disk->exists($path), 404);
        return $disk->response($path, null, [
            'Content-Type' => getimagesize($disk->path($path))['mime'],
            'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function checkRevision(Request $request, object $p): void
    {
        $revision = $request->validate(['revision' => 'required|integer|min:0'])['revision'];
        throw_if($p->revision !== (int) $revision, CodedError::class, 'conflict');
    }

    public function save(Request $request, string $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $p = $this->project($request, $id, true);
            $this->checkRevision($request, $p);
            $old = json_decode($p->snapshot ?? '[]', true);
            $snapshot = EditorSnapshot::validated($request->input('snapshot', []), $id, EditorSnapshot::designs($old),
                array_filter(array_column($old['items'] ?? [], 'slug')));
            $same = $p->print_revision !== null;
            // Items are matched by content, so removing one product keeps the approval of the others.
            $content = fn (array $item) => json_encode(array_diff_key($item, ['approved' => true]));
            $previous = [];
            foreach ($old['items'] ?? [] as $item) $previous[$content($item)] = (bool) ($item['approved'] ?? false);
            foreach ($snapshot['items'] as &$item) {
                $approved = $previous[$content($item)] ?? null;
                if ($approved === null) {
                    $same = false;
                    $item['approved'] = false;
                } elseif (($item['approved'] ?? false) && !$approved) {
                    abort_unless($p->print_revision !== null, 422);
                }
            }
            unset($item);
            $same = $same && count($snapshot['items']) === count($old['items'] ?? []);
            $json = json_encode($snapshot, JSON_THROW_ON_ERROR);
            if ($json !== $p->snapshot) {
                Projects::renew($p, ['snapshot' => $json, 'revision' => $p->revision + 1,
                    'print_revision' => $same ? $p->print_revision : null, 'design_key' => null]);
            }
            return $this->present(DB::table('editor_projects')->find($id));
        });
    }

    public function rename(Request $request, string $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $p = $this->project($request, $id, true);
            $this->checkRevision($request, $p);
            $name = $request->validate(['name' => 'required|string|max:100'])['name'];
            if ($name !== $p->name) Projects::renew($p, ['name' => $name]);
            return $this->present(DB::table('editor_projects')->find($id));
        });
    }

    public function copy(Request $request, string $id)
    {
        $user = $this->owner($request);
        return DB::transaction(function () use ($user, $id, $request) {
            $p = $this->project($request, $id, true);
            abort_unless($p->user_id && $p->snapshot, 404);
            $snapshot = json_decode($p->snapshot, true);
            foreach ($snapshot['items'] as &$item) $item['approved'] = false;
            unset($item);
            $copy = $this->start($user, $p->name, null, json_encode($snapshot, JSON_THROW_ON_ERROR));
            $disk = Projects::disk();
            foreach (EditorSnapshot::hashes(json_decode($p->snapshot, true)) as $hash) {
                $disk->copy(Projects::folder($id)."/assets/$hash", Projects::folder($copy->id)."/assets/$hash");
            }
            return $this->present($copy);
        });
    }

    public function remove(Request $request, string $id)
    {
        DB::transaction(function () use ($request, $id) {
            $p = $this->project($request, $id, true);
            $this->checkRevision($request, $p);
            throw_if(DB::table('cart_lines')->where('project_id', $p->id)->whereNull('removed_at')->exists(), CodedError::class, 'in_cart');
            // The design of an order that can still be sent back for changes is needed to change it.
            throw_if(DB::table('order_lines')->join('orders', 'orders.id', 'order_id')->where('project_id', $p->id)
                ->whereIn('orders.status', ['paid', 'processing', 'needs_revision', 'preparing'])->exists(), CodedError::class, 'in_order');
            DB::table('cart_lines')->where('project_id', $p->id)->delete();
            Projects::remove($p);
        });
        return response()->noContent();
    }

    public function print(Request $request, string $id)
    {
        return DB::transaction(function () use ($request, $id) {
            $p = $this->project($request, $id, true);
            $this->checkRevision($request, $p);
            abort_unless($p->snapshot, 422);
            $item = $request->validate(['item' => 'sometimes|integer|between:0,4'])['item'] ?? null;
            // A design already in the cart may hold the last unit itself; the cart checks stock for it.
            $brief = (new PrintComposer())->render($p, $item, checkStock: !$p->kept_at);
            DB::table('editor_projects')->where('id', $id)->update(['print_revision' => $p->revision]);
            return $brief;
        });
    }

    public function output(Request $request, string $id, int $item, int $page)
    {
        $p = $this->project($request, $id);
        abort_unless($p->print_revision !== null, 404);
        $path = Projects::folder($id)."/print/$p->print_revision/$item-$page";

        return $this->file(Projects::disk()->exists("$path.proof.png") ? "$path.proof.png" : "$path.png");
    }
}
