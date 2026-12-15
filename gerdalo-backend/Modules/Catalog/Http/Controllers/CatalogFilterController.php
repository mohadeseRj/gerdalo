<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\Product;
use Modules\Catalog\Services\CatalogColorPalette;
use Modules\Catalog\Services\CatalogFilters;
use Modules\Log\Services\LogService;

final class CatalogFilterController
{
    public function index(Request $request, CatalogFilters $filters): JsonResponse
    {
        $data = $request->validate(['section' => ['required', Rule::in(CatalogFilters::SECTIONS)]]);

        return response()->json($filters->present($data['section'], ContentLocale::fromRequest($request)))
            ->header('Cache-Control', 'no-store');
    }

    public function settings(): JsonResponse
    {
        $settings = CatalogFilters::settings();
        $ids = collect($settings['filters'])->pluck('options')->flatten(1)->pluck('product_ids')->flatten()->unique()->all();
        $settings['products'] = Product::query()->whereKey($ids)->pluck('name', 'id')->all();
        $settings['color_palette'] = CatalogColorPalette::choices();

        return response()->json($settings)->header('Cache-Control', 'no-store');
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'version' => ['required', 'integer', 'min:1'],
            'filters' => ['present', 'array', 'list', 'max:20'],
            'filters.*' => ['required', 'array:key,source,labels,sections,options,color_keys'],
            'filters.*.key' => ['required', 'regex:/\A[a-z][a-z0-9_-]{0,47}\z/', 'not_in:all,sort,constructor', 'distinct'],
            'filters.*.source' => ['required', Rule::in(CatalogFilters::SOURCES)],
            'filters.*.labels' => ['required', 'array:fa,en'],
            'filters.*.labels.fa' => ['required_without:filters.*.labels.en', 'nullable', 'string', 'max:80'],
            'filters.*.labels.en' => ['required_without:filters.*.labels.fa', 'nullable', 'string', 'max:80'],
            'filters.*.sections' => ['present', 'array', 'list', 'max:4'],
            'filters.*.sections.*' => ['required', Rule::in(CatalogFilters::SECTIONS)],
            'filters.*.color_keys' => ['exclude_unless:filters.*.source,color', 'array', 'list', 'min:1', 'max:'.count(CatalogColorPalette::keys())],
            'filters.*.color_keys.*' => ['required', 'string', Rule::in(CatalogColorPalette::keys())],
            'filters.*.options' => ['exclude_unless:filters.*.source,custom', 'required', 'array', 'list', 'max:25'],
            'filters.*.options.*' => ['required', 'array:key,labels,product_ids'],
            'filters.*.options.*.key' => ['required', 'regex:/\A[a-z][a-z0-9_-]{0,47}\z/', 'distinct'],
            'filters.*.options.*.labels' => ['required', 'array:fa,en'],
            'filters.*.options.*.labels.fa' => ['required_without:filters.*.options.*.labels.en', 'nullable', 'string', 'max:80'],
            'filters.*.options.*.labels.en' => ['required_without:filters.*.options.*.labels.fa', 'nullable', 'string', 'max:80'],
            'filters.*.options.*.product_ids' => ['present', 'array', 'list', 'max:250'],
            'filters.*.options.*.product_ids.*' => ['required', 'integer', 'min:1'],
        ]);

        foreach ($data['filters'] as $index => &$filter) {
            $filter['sections'] = array_values(array_unique($filter['sections']));
            if (in_array($filter['key'], ['category_id', 'type'], true) && $filter['key'] !== $filter['source']) {
                throw ValidationException::withMessages(["filters.$index.source" => 'The source of a default filter cannot be changed.']);
            }
            if (isset($filter['color_keys'])) {
                $filter['color_keys'] = array_values(array_unique($filter['color_keys']));
            }
            $filter['options'] ??= [];
            foreach ($filter['options'] as &$option) {
                $option['product_ids'] = array_values(array_unique(array_map('intval', $option['product_ids'])));
            }
            unset($option);
        }
        unset($filter);

        DB::transaction(function () use ($data, $request) {
            $before = CatalogFilters::settings();
            $updated = DB::table('catalog_filter_configuration')->where('id', 1)->where('version', $data['version'])
                ->update(['filters' => json_encode($data['filters'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), 'version' => DB::raw('version + 1')]);
            abort_unless($updated, 409, 'Filter configuration has changed.');

            LogService::audit($request->user(), 'catalog', 'filters.update', [
                'before' => $before, 'after' => ['version' => $data['version'] + 1, 'filters' => $data['filters']],
            ], 'filter_configuration', 1);
        });

        return $this->settings();
    }
}
