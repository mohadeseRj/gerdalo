<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Modules\Catalog\Models\DesignVersion;
use Modules\Catalog\Models\ProductModel;

final class EditorSnapshot
{
    /** Gallery designs already placed in a snapshot. */
    public static function designs(array $snapshot): array
    {
        $ids = array_column($snapshot['items'] ?? [], 'source');
        foreach ($snapshot['items'] ?? [] as $item) {
            foreach ($item['pages'] as $page) $ids = array_merge($ids, array_column($page, 'design'));
        }

        return array_values(array_unique(array_filter($ids)));
    }

    /** A design that lost its permission stays in a saved draft but cannot be added again. */
    public static function validated(array $data, string $project, array $known = [], array $placed = []): array
    {
        $rules = [
            'current' => 'required|integer|between:0,4',
            'area' => 'required|integer|between:0,19',
            'items' => 'required|list|array|min:1|max:5',
            'items.*' => 'array:slug,variant,pages,sample,approved,source',
            'items.*.source' => 'nullable|integer',
            'items.*.slug' => 'nullable|string|max:200',
            'items.*.sample' => 'nullable|in:tshirt,mug,tote,phone,sweatshirt',
            'items.*.variant' => 'required|integer|min:0',
            'items.*.approved' => 'sometimes|boolean',
            'items.*.pages' => 'required|array|list|min:1|max:20',
            'items.*.pages.*' => 'array|list|max:20',
            'items.*.pages.*.*' => 'array:id,kind,name,design,asset,x,y,width,height,angle,locked,text,font,color,arc,spacing,weight,flipX,flipY,crop',
            'files' => 'present|array|list|max:100',
            'files.*' => 'array:asset,name',
            'files.*.asset' => 'required|regex:/^[a-f0-9]{64}$/',
            'files.*.name' => 'required|string|max:255',
        ];
        foreach ([
            'id' => 'required|uuid', 'kind' => 'required|in:text,graphic,image', 'design' => 'nullable|integer',
            'name' => 'nullable|string|max:255', 'asset' => 'required|regex:/^[a-f0-9]{64}$/',
            'x' => 'required|numeric|between:-10,10', 'y' => 'required|numeric|between:-10,10',
            'width' => 'required|numeric|between:0.0001,3', 'height' => 'required|numeric|between:0.0001,3',
            'angle' => 'required|numeric|between:-180,180', 'locked' => 'sometimes|boolean',
            'text' => 'nullable|string|max:160', 'font' => ['nullable', 'regex:/^(vazir|lora|quick|editorFont[0-9]+)$/'],
            'color' => 'nullable|regex:/^#[0-9a-fA-F]{6}$/', 'arc' => 'nullable|numeric|between:-180,180',
            'spacing' => 'nullable|numeric|between:0,60', 'weight' => 'nullable|integer|between:300,800',
            'flipX' => 'sometimes|boolean', 'flipY' => 'sometimes|boolean', 'crop' => 'sometimes|array:left,right,top,bottom',
        ] as $key => $rule) $rules['items.*.pages.*.*.'.$key] = $rule;
        foreach (['left', 'right', 'top', 'bottom'] as $edge) {
            $rules["items.*.pages.*.*.crop.$edge"] = 'required_with:items.*.pages.*.*.crop|numeric|between:0,0.45';
        }
        $snapshot = Validator::make($data, $rules)->validate();
        abort_unless(isset($snapshot['items'][$snapshot['current']]['pages'][$snapshot['area']]), 422);
        $disk = EditorProjects::disk();
        $folder = EditorProjects::folder($project);
        $files = [];
        foreach ($snapshot['items'] as &$item) {
            $model = null;
            if ($item['slug'] ?? null) {
                // A product already in the draft may have stopped selling; the design is still saved (the cart refuses it).
                $model = (in_array($item['slug'], $placed, true) ? ProductModel::query() : ProductModel::publishedRaw())
                    ->where('slug', $item['slug'])->first();
                abort_unless($model && $model->variants()->whereKey($item['variant'])->exists(), 422);
                if (isset($item['source']) && !in_array($item['source'], $known)) {
                    abort_unless(DesignPages::allowed($item['source'], $model->id), 422, 'design');
                }
                $areas = DB::table('catalog_model_print_areas')->where('product_model_id', $model->id)->orderBy('position')
                    ->get(['name', 'width_mm', 'height_mm', 'pixel_width', 'pixel_height'])->all();
                abort_unless(count($item['pages']) === max(1, count($areas)), 422);
                $item['name'] = $model->name;
                $item['areas'] = $areas;
                $item['version'] = $model->raw_version;
            } else {
                abort_unless(isset($item['sample']) && !$item['variant'] && count($item['pages']) === 1, 422);
                $item['name'] = $item['sample'];
                $item['areas'] = [];
            }
            foreach ($item['pages'] as &$page) {
                foreach ($page as &$layer) {
                    $hash = $layer['asset'];
                    if (!isset($files[$hash])) {
                        $path = $disk->path("$folder/assets/$hash");
                        $size = is_file($path) ? getimagesize($path) : false;
                        abort_unless($size, 422);
                        $files[$hash] = [$size[0], $size[1]];
                    }
                    [$layer['pixelWidth'], $layer['pixelHeight']] = $files[$hash];
                    if ($design = $layer['design'] ?? null) {
                        // Gallery art keeps its own colors and frame; its quality is that of the original.
                        abort_unless(isset($model) && $layer['kind'] === 'image' && empty($layer['crop']) && empty($layer['color']), 422);
                        abort_unless(in_array($design, $known) || DesignPages::allowed($design, $model->id), 422, 'design');
                        $version = DesignVersion::findOrFail($design);
                        [$layer['pixelWidth'], $layer['pixelHeight']] = [$version->width, $version->height];
                    }
                }
                unset($layer);
            }
            unset($page);
        }
        unset($item);
        foreach ($snapshot['files'] as $file) abort_unless($disk->exists("$folder/assets/".$file['asset']), 422);
        return $snapshot;
    }

    public static function hashes(array $snapshot): array
    {
        $hashes = array_column($snapshot['files'] ?? [], 'asset');
        foreach ($snapshot['items'] ?? [] as $item) {
            foreach ($item['pages'] as $page) $hashes = array_merge($hashes, array_column($page, 'asset'));
        }
        return array_unique($hashes);
    }
}
