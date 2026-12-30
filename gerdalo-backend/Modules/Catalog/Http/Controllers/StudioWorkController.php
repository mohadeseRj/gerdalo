<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\MarketplaceSettings;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Modules\Catalog\Models\CatalogCollection;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Models\StudioWork;
use Modules\Catalog\Services\DesignFiles;
use Modules\Catalog\Services\PriceTables;
use Modules\Catalog\Services\StudioPublishing;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;
use Modules\Users\Support\MarketplaceIdentity;

final class StudioWorkController
{
    public function __construct(private StudioPublishing $publishing) {}

    private function designers()
    {
        return User::marketplace()->where('designer_status', 'approved')->where('is_active', true)
            ->join('content_translations as ct', 'ct.designer_id', 'users.id')
            ->where('ct.locale', 'fa')->where('ct.status', 'published')->whereNotNull('ct.name');
    }

    private function estimate(array $settings, ?\DateTimeInterface $submitted = null): array
    {
        $days = $settings['design_review_days'];
        $start = $submitted ? CarbonImmutable::instance($submitted) : CarbonImmutable::now();
        $date = MarketplaceSettings::addWorkingDays($start, $days, $settings);
        return ['days' => $days, 'date' => $date->setTimezone('Asia/Tehran')->toDateString()];
    }

    public function index(Request $request)
    {
        $filter = $request->validate(['q' => 'nullable|string|max:180', 'status' => 'nullable|in:draft,pending_review,rejected,approved,published,stopped']);
        $admin = $request->user()->isAdmin();
        $query = StudioWork::query()->when(isset($filter['status']), fn ($q) => $q->where('status', $filter['status']))
            ->when(isset($filter['q']), fn ($q) => $q->where('name', 'like', '%'.$filter['q'].'%'));
        if ($admin) {
            $query->orderByRaw("CASE WHEN status = 'pending_review' THEN 0 ELSE 1 END")->orderBy('submitted_at')->orderBy('id');
        } else {
            $query->owned($request->user())->latest('updated_at');
        }
        $settings = MarketplaceSettings::read()['values'];
        $items = $query->paginate(30)->through(function (StudioWork $work) use ($settings) {
            $products = $work->products()->join('products', 'products.id', 'studio_work_products.product_id');
            return ['id' => $work->id, 'name' => $work->name, 'status' => $work->status, 'reason' => $work->stop_reason,
                'revision' => $work->revision,
                'response_estimate' => $work->status === 'pending_review' ? $this->estimate($settings, $work->submitted_at) : null,
                'slug' => (clone $products)->where('products.status', 'published')->value('products.slug'),
                'file' => $work->draft['file'] ?? null, 'count' => $products->count(), 'submitted' => $work->submitted_at,
                'price' => $products->join('catalog_price_cards as card', 'card.product_id', 'products.id')->min('card.unit')];
        });
        $invites = $admin ? [] : StudioWork::whereNotNull('partners')->where('designer_id', '!=', $request->user()->id)
            ->get()->flatMap(fn ($work) => collect($work->partners)->where('id', $request->user()->id)
                ->map(fn ($partner) => $partner + ['work' => $work->id, 'name' => $work->name, 'revision' => $work->revision,
                    'earnings' => $this->earnings($work, $partner['id'])]))->values();
        return response()->json(['items' => $items, 'invites' => $invites])->header('Cache-Control', 'private, no-store');
    }

    private function earnings(StudioWork $work, int $partner): array
    {
        $weights = StudioPublishing::weights($work);
        $rows = [];
        $prices = app(PriceTables::class);
        foreach ($work->products()->get() as $link) {
            $model = \Modules\Catalog\Models\ProductModel::findOrFail($link->product_model_id);
            if (!$model->price_ready) continue;
            $variant = $model->variants()->where('is_active', true)->first();
            if (!$variant) continue;
            $row = $prices->row($model, $variant, $prices->current($model), 1, $work->draft['factor']);
            $row['designs'][0]['partners'] = $weights;
            $rows[] = ['model' => $model->name, 'amount' => app(\Modules\Catalog\Services\PriceEngine::class)->quote([$row])['partners'][$partner]];
        }
        return $rows;
    }

    public function options(Request $request)
    {
        $data = $request->validate(['file' => 'nullable|integer', 'factor' => 'nullable|integer|between:0,1000',
            'work' => 'nullable|integer', 'models' => 'sometimes|array'] + $this->modelRules());
        $work = isset($data['work']) ? StudioWork::owned($request->user())->findOrFail($data['work']) : null;
        $factor = $data['factor'] ?? 100;
        abort_if($factor > ($work?->factor_limit ?? $request->user()->design_factor_limit ?? 300), 422);
        $file = isset($data['file']) ? $this->publishing->file($request->user(), $data['file']) : null;
        return response()->json(['factor_limit' => $work?->factor_limit ?? $request->user()->design_factor_limit ?? 300,
            'models' => array_values($this->publishing->options($file, $factor, $data['models'] ?? [])),
            'response_estimate' => $this->estimate(MarketplaceSettings::read()['values'],
                $work?->status === 'pending_review' ? $work->submitted_at : null),
            'topics' => DB::table('studio_topics')->whereNull('merged_into')->get(),
            'partners' => $this->designers()->where('users.id', '!=', $request->user()->id)->get(['users.id', 'ct.name']),
            'collections' => CatalogCollection::query()->ownedByDesigner($request->user()->id)->with('translations')
                ->orderByDesc('id')->get()->map(fn (CatalogCollection $collection) => ['id' => $collection->id,
                    'name' => $collection->translations->sortBy(fn ($row) => $row->locale === 'fa' ? 0 : 1)->first()?->name]),
            'upload_type' => DB::table('designer_product_types')->orderBy('product_type')->value('product_type'),
            'terms' => app(DesignerTerms::class)->hasAcceptedCurrent($request->user())]);
    }

    public function show(Request $request, int $id)
    {
        $admin = $request->user()->isAdmin();
        $work = StudioWork::when(!$admin, fn ($q) => $q->owned($request->user()))->findOrFail($id);
        if ($admin && $work->status === 'pending_review') {
            StudioWork::whereKey($id)->where('status', 'pending_review')
                ->where(fn ($q) => $q->whereNull('reviewer_id')->orWhere('opened_at', '<', now()->subMinutes(15)))
                ->update(['opened_at' => now(), 'reviewer_id' => $request->user()->id]);
            $work->refresh();
        }
        $products = $work->models();
        $file = isset($work->draft['file']) ? DesignVersion::find($work->draft['file']) : null;
        $reviewer = $work->reviewer_id ? User::find($work->reviewer_id) : null;
        return response()->json(['work' => $work, 'products' => (object) $products,
            'reviewer' => $reviewer ? trim($reviewer->first_name.' '.$reviewer->last_name) : null,
            'models' => $admin ? array_values($this->publishing->options($file, $work->draft['factor'], $work->draft['models'])) : [],
            'file' => $file, 'brand' => $admin && $work->designer->position === 'studio-brand',
            'designer' => $admin ? $work->designer->only('first_name', 'last_name') : null,
        ])->header('Cache-Control', 'private, no-store');
    }

    private function modelRules(): array
    {
        return ['models.*' => 'array:colors,cover,x,y,scale', 'models.*.colors' => 'required|array|min:1',
            'models.*.colors.*' => 'nullable|string|max:100', 'models.*.cover' => 'present|nullable|string|max:100',
            'models.*.x' => 'required|numeric|between:0,100', 'models.*.y' => 'required|numeric|between:0,100',
            'models.*.scale' => 'required|numeric|between:1,100'];
    }

    public function save(Request $request, ?int $id = null)
    {
        $data = $request->validate(['revision' => 'required|integer|min:0', 'name' => 'nullable|string|max:180',
            'english' => 'nullable|string|max:180', 'description' => 'nullable|string|max:20000',
            'file' => 'nullable|integer', 'source' => 'nullable|integer', 'style' => 'nullable|integer',
            'topic' => 'nullable|integer', 'collection' => 'sometimes|nullable|integer', 'tags' => 'array|max:10', 'tags.*' => 'string|max:60|distinct',
            'models' => 'present|array', 'factor' => 'required|integer|between:0,1000', 'step' => 'required|integer|between:1,4',
            'custom' => 'required|boolean', 'allowed' => 'present|array', 'allowed.*' => 'integer|distinct',
            'rights' => 'required|boolean', 'matches' => 'required|boolean', 'auto' => 'required|boolean',
            'partners' => 'array|max:20', 'partners.*' => 'array:id,weight', 'partners.*.id' => 'required|integer|distinct',
            'partners.*.weight' => 'required|integer|between:1,9999',
        ] + $this->modelRules());
        return DB::transaction(function () use ($request, $data, $id) {
            $owner = $request->user();
            $work = $id ? StudioWork::owned($owner)->lockForUpdate()->findOrFail($id)
                : new StudioWork(['designer_id' => $owner->id, 'status' => 'draft', 'revision' => 0, 'factor_limit' => $owner->design_factor_limit ?? 300]);
            abort_if($work->revision !== (int) $data['revision'] || $work->status === 'pending_review', 409);
            abort_if($data['factor'] > $work->factor_limit || ($data['factor'] > 300 && MarketplaceIdentity::missing($owner)), 422);
            abort_if(array_diff($data['allowed'], array_keys($data['models'])), 422);
            if (isset($data['file'])) $this->publishing->file($owner, $data['file']);
            if (isset($data['collection'])
                && !CatalogCollection::query()->ownedByDesigner($owner->id)->whereKey($data['collection'])->exists()) {
                // One deleted after it was chosen is simply dropped.
                abort_unless(($work->draft['collection'] ?? null) === $data['collection'], 422);
                $data['collection'] = null;
            }
            if ($id) abort_if(($data['source'] ?? null) !== ($work->draft['source'] ?? null), 422);
            $partners = $data['partners'] ?? [];
            $ids = array_column($partners, 'id');
            abort_if(in_array($owner->id, $ids) || array_sum(array_column($partners, 'weight')) >= 10000, 422);
            abort_unless($this->designers()->whereIn('users.id', $ids)->distinct()->count('users.id') === count($ids), 422);
            $old = collect($work->partners)->keyBy('id');
            foreach ($partners as &$partner) {
                $saved = $old->get($partner['id']);
                $partner['accepted'] = $saved && $saved['weight'] === $partner['weight'] && $saved['accepted'];
            }
            unset($partner);
            unset($data['revision'], $data['partners']);
            foreach ($data['models'] as &$choice) {
                $choice['colors'] = array_map(fn ($color) => $color ?? '', $choice['colors']);
                $choice['cover'] ??= '';
            }
            unset($choice);
            abort_if($work->approved && $work->partners !== $partners && $work->products()->exists(), 409);
            $work->draft = $data;
            $work->partners = $partners;
            $work->name = $data['name'] ?? '';
            $work->revision++;
            $work->save();
            foreach ($work->models() as $modelId => $entry) {
                $product = Product::lockForUpdate()->findOrFail($entry['product_id']);
                $changes = ['design_factor' => $data['factor']];
                if (!isset($data['models'][$modelId])) {
                    $changes += ['status' => 'draft', 'is_visible' => false, 'published_at' => null];
                }
                $product->fill($changes);
                if ($product->isDirty()) {
                    $product->version++;
                    $product->save();
                    app(PriceTables::class)->refreshProduct($product);
                }
                if (!$data['custom'] || !in_array($modelId, $data['allowed']) || !isset($data['models'][$modelId])) {
                    $work->products()->where('product_model_id', $modelId)->update(['customizable' => false]);
                }
            }
            return response()->json($work, $id ? 200 : 201);
        });
    }

    public function action(Request $request, int $id, string $action)
    {
        $revision = $request->validate(['revision' => 'required|integer'])['revision'];
        return DB::transaction(function () use ($request, $id, $action, $revision) {
            $actor = $request->user();
            $work = StudioWork::lockForUpdate()->findOrFail($id);
            abort_unless($work->revision === (int) $revision, 409);
            if ($action === 'accept') {
                $partners = collect($work->partners)->keyBy('id');
                abort_unless($partners->has($actor->id), 403);
                abort_if($partners[$actor->id]['accepted'], 409);
                $partners[$actor->id] = ['accepted' => true] + $partners[$actor->id];
                $work->partners = $partners->values()->all();
            } else {
                abort_unless($work->designer_id === $actor->id, 403);
                if ($action === 'submit') {
                    abort_if($work->status === 'pending_review', 409);
                    $this->publishing->validate($work);
                    $work->status = 'pending_review';
                    $work->submitted_at = now();
                    NoticePublisher::admins('admin_review');
                } elseif ($action === 'withdraw') {
                    abort_unless($work->status === 'pending_review', 409);
                    $work->status = 'draft';
                } elseif ($action === 'delete') {
                    abort_unless(in_array($work->status, ['draft', 'rejected']) && !$work->products()->exists(), 409);
                    $work->delete();
                    return response()->noContent();
                } elseif ($action === 'copy') {
                    abort_unless($work->status === 'draft', 409);
                    $draft = $work->draft;
                    $draft['rights'] = $draft['matches'] = false;
                    return response()->json(StudioWork::create(['designer_id' => $actor->id, 'draft' => $draft,
                        'name' => $work->name, 'revision' => 0, 'status' => 'draft']), 201);
                } else {
                    $publish = $action === 'publish';
                    abort_if($work->stop_reason || !in_array($work->status, $publish ? ['approved','stopped'] : ['published']), 409);
                    $this->visibility($work, $publish);
                }
            }
            $work->reviewer_id = $work->opened_at = null;
            $work->revision++;
            $work->save();
            if ($action === 'submit') {
                $work->response_estimate = $this->estimate(MarketplaceSettings::read()['values'], $work->submitted_at);
            }
            return response()->json($action === 'accept' ? ['accepted' => true] : $work);
        });
    }

    private function visibility(StudioWork $work, bool $publish): void
    {
        $ids = $work->products()->where('stopped', false)->whereIn('product_model_id', array_keys($work->draft['models']))->pluck('product_id');
        abort_if($publish && $ids->isEmpty(), 409);
        Product::whereIn('id', $ids)->update(['status' => $publish ? 'published' : 'draft',
            'is_visible' => $publish, 'published_at' => $publish ? now() : null, 'version' => DB::raw('version + 1')]);
        $work->status = $publish ? 'published' : 'stopped';
        if ($publish) StudioPublishing::addToCollection($work, $ids->all());
    }

    public function decide(Request $request, int $id)
    {
        $data = $request->validate(['revision' => 'required|integer', 'decision' => 'required|in:approve,partial,repair',
            'reason' => 'required_if:decision,repair|nullable|string|max:2000',
            'issues' => 'required_if:decision,partial|array', 'issues.*' => 'required|string|max:2000']);
        $admin = $request->user();
        if ($data['decision'] !== 'repair') abort_unless($admin->can('designers.designs.approve'), 403);
        if ($data['decision'] !== 'approve') abort_unless($admin->can('designers.designs.reject'), 403);
        $written = [];
        try {
            return DB::transaction(function () use ($id, $data, $admin, &$written) {
                $work = StudioWork::lockForUpdate()->findOrFail($id);
                abort_unless($work->status === 'pending_review' && $work->revision === (int) $data['revision'], 409);
                $models = $work->draft['models'];
                $issues = match ($data['decision']) {
                    'repair' => array_fill_keys(array_keys($models), $data['reason']),
                    'partial' => $data['issues'],
                    default => [],
                };
                abort_if(array_diff_key($issues, $models) || ($data['decision'] === 'partial' && count($issues) >= count($models)), 422);
                $approved = array_diff_key($models, $issues);
                if ($approved) {
                    $options = $this->publishing->validate($work);
                    $existing = $work->models();
                    foreach ($approved as $key => $choice) {
                        $snapshot = StudioPublishing::snapshot($work->draft, $key);
                        if (($existing[$key]['snapshot'] ?? null) === $snapshot && !$work->stop_reason
                            && !$existing[$key]['stopped'] && !isset($work->issues[$key])
                            && $existing[$key]['customizable'] === $snapshot['custom']) continue;
                        $this->publishing->apply($work, $key, $options[$key], $written);
                    }
                    $work->approved = $work->draft;
                    $work->stop_reason = null;
                }
                $work->issues = $issues;
                $work->status = $issues ? 'rejected' : ($work->products()->join('products', 'products.id', 'studio_work_products.product_id')
                    ->where('products.status', 'published')->exists() ? 'published' : 'approved');
                $work->reviewer_id = $work->opened_at = null;
                $work->revision++;
                $work->save();
                LogService::audit($admin, 'catalog', 'studio.'.$data['decision'], ['issues' => $issues], 'studio_work', $id);
                NoticePublisher::review($work->designer, 'design_review', $issues ? 'rejected' : 'approved');
                $next = StudioWork::where('status', 'pending_review')->orderBy('submitted_at')->orderBy('id')->value('id');
                return response()->json(['work' => $work, 'next' => $next]);
            });
        } catch (\Throwable $error) {
            Storage::disk(config('catalog.images.disk'))->delete($written);
            throw $error;
        }
    }

    public function control(Request $request, int $id)
    {
        $data = $request->validate(['revision' => 'required|integer', 'action' => 'required|in:stop,limit,release_income', 'hold_income' => 'sometimes|boolean',
            'reason' => 'required_if:action,stop|nullable|string|max:2000', 'product' => 'nullable|integer',
            'limit' => 'required_if:action,limit|integer|between:301,1000', 'basis' => 'required_if:action,limit|in:brand,limited']);
        return DB::transaction(function () use ($request, $data, $id) {
            $work = StudioWork::lockForUpdate()->findOrFail($id);
            abort_unless($work->revision === (int) $data['revision'], 409);
            if ($data['action'] === 'limit') {
                abort_unless($request->user()->can('panel.prices.update'), 403);
                abort_if(MarketplaceIdentity::missing($work->designer) || $work->draft['factor'] > $data['limit'], 422);
                $work->factor_limit = $data['limit'];
                $work->factor_basis = $data['basis'];
            } elseif ($data['action'] === 'release_income') {
                abort_unless($request->user()->can('designers.designs.reject'), 403);
                abort_unless($work->income_held_at, 409);
                $work->income_held_at = $work->income_hold_reason = null;
            } else {
                abort_unless($request->user()->can('designers.designs.reject'), 403);
                if (isset($data['product'])) {
                    $row = $work->products()->where('product_id', $data['product']);
                    abort_unless($row->update(['stopped' => true, 'customizable' => false]), 404);
                    Product::whereKey($data['product'])->update(['status' => 'draft', 'is_visible' => false, 'version' => DB::raw('version + 1')]);
                    $work->issues = [$row->value('product_model_id') => $data['reason']] + ($work->issues ?? []);
                    if ($work->status !== 'pending_review') $work->status = 'rejected';
                } else {
                    $this->visibility($work, false);
                    $work->stop_reason = $data['reason'];
                }
                // A copyright report can also keep the pending income until it is settled (F-364).
                if (!empty($data['hold_income'])) {
                    $work->income_held_at = now();
                    $work->income_hold_reason = $data['reason'];
                    foreach (array_keys(StudioPublishing::weights($work)) as $designer) {
                        DB::afterCommit(fn () => rescue(fn () => NoticePublisher::publish(User::findOrFail($designer), 'income_hold',
                            ['name' => $work->name, 'reason' => $data['reason']])));
                    }
                }
            }
            $work->revision++;
            $work->save();
            LogService::audit($request->user(), 'catalog', 'studio.'.$data['action'], $data, 'studio_work', $id);
            return response()->json($work);
        });
    }

    public function preview(Request $request, int $id)
    {
        $file = $request->user()->isAdmin() ? DesignVersion::findOrFail($id) : $this->publishing->file($request->user(), $id);
        return Storage::disk(DesignFiles::DISK)->response($file->preview_path, 'preview.webp', [
            'Cache-Control' => 'private, no-store', 'Content-Type' => 'image/webp', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function import(Request $request, string $project)
    {
        $owner = $request->user();
        // A draft, or a design already kept in "my designs" (F-316).
        $row = DB::table('editor_projects')->where('user_id', $owner->id)
            ->where(fn ($q) => $q->whereNotNull('kept_at')->orWhere('expires_at', '>', now()))->find($project);
        abort_unless($row?->snapshot, 404);
        $snapshot = json_decode($row->snapshot, true, flags: JSON_THROW_ON_ERROR);
        $index = $snapshot['current'];
        $item = $snapshot['items'][$index];
        $model = \Modules\Catalog\Models\ProductModel::publishedRaw()->where('slug', $item['slug'] ?? null)->firstOrFail();
        $policy = \Modules\Catalog\Models\DesignerProductType::findOrFail($model->product_type);
        $source = $item['source'] ?? null;
        if ($source) abort_unless(StudioPublishing::gallery()->where('products.design_version_id', $source)
            ->where('swp.product_model_id', $model->id)->exists(), 422);
        $pages = (new \Modules\Catalog\Services\PrintComposer)->render($row, $index, false, checkStock: !$row->kept_at);
        abort_unless(count($pages) === 1, 422);
        $disk = \Modules\Catalog\Services\EditorProjects::disk();
        $path = $disk->path("projects/$project/print/$row->revision/import/$index-".$pages[0]['page'].'.png');
        $file = new \Illuminate\Http\UploadedFile($path, 'design.png', 'image/png', UPLOAD_ERR_OK, true);
        $version = app(DesignFiles::class)->upload($owner, $policy, $file, null, false);
        return response()->json(['file' => $version->id, 'name' => $row->name, 'source' => $source]);
    }

    public function gallery(Request $request)
    {
        $query = StudioPublishing::gallery()->when($request->integer('model'), fn ($q, $id) => $q->where('swp.product_model_id', $id));
        return response()->json($query->join('product_models as raw', 'raw.id', 'swp.product_model_id')->get(['products.id', 'products.name', 'products.slug', 'products.main_image_url', 'raw.slug as model',
            'products.design_version_id', 'swp.product_model_id']))->header('Cache-Control', 'no-store');
    }

    public function galleryImage(int $id)
    {
        abort_unless(StudioPublishing::gallery()->where('products.design_version_id', $id)->exists(), 404);
        $path = app(DesignFiles::class)->publicPreview(DesignVersion::findOrFail($id));
        return Storage::disk(DesignFiles::DISK)->response($path, 'preview.webp', [
            'Cache-Control' => 'no-store', 'Content-Type' => 'image/webp', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function topicList()
    {
        return response()->json(DB::table('studio_topics')->whereNull('merged_into')->orderBy('kind')->orderBy('id')->get());
    }

    public function topics(Request $request)
    {
        $data = $request->validate(['kind' => 'required|in:style,topic', 'fa' => 'required_without:merge|string|max:100',
            'en' => 'required_without:merge|string|max:100', 'merge' => 'nullable|integer', 'into' => 'required_with:merge|integer|different:merge']);
        if (isset($data['merge'])) {
            DB::transaction(function () use ($data) {
                $ids = DB::table('studio_topics')->where('kind', $data['kind'])->whereNull('merged_into')
                    ->whereIn('id', [$data['merge'], $data['into']])->lockForUpdate()->pluck('id');
                abort_unless($ids->count() === 2, 422);
                DB::table('studio_topics')->where('id', $data['merge'])->update(['merged_into' => $data['into']]);
                StudioWork::where('draft->'.$data['kind'], $data['merge'])->lockForUpdate()->each(function ($work) use ($data) {
                    $work->draft = [$data['kind'] => $data['into']] + $work->draft;
                    $work->revision++;
                    $work->save();
                });
            });
        } else {
            DB::table('studio_topics')->insert(collect($data)->only(['kind', 'fa', 'en'])->all());
        }
        return $this->topicList();
    }
}
