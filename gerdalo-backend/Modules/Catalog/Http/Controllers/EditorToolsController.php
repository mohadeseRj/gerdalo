<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Log\Services\LogService;

final class EditorToolsController
{
    private static function tools(bool $public)
    {
        return DB::table('catalog_editor_tools')->where('kind', '!=', 'settings')->when($public, fn ($q) => $q->where('published', true))
            ->orderByDesc('id')->get()->map(function ($row) use ($public) {
                $data = json_decode($row->content, true, flags: JSON_THROW_ON_ERROR);
                if ($public) unset($data['license']);
                return $data + ['id' => $row->id, 'kind' => $row->kind, 'published' => (bool) $row->published,
                    'asset' => $row->path ? "/v1/editor-assets/$row->id" : null];
            });
    }

    public static function published()
    {
        return self::tools(true);
    }

    public static function settings()
    {
        $json = DB::table('catalog_editor_tools')->where('kind', 'settings')->latest('id')->value('content');
        return ($json ? json_decode($json, true, flags: JSON_THROW_ON_ERROR) : []) + [
            'formats' => ['png', 'jpeg', 'webp', 'heic', 'pdf', 'svg'],
            'maxKb' => 20480, 'minimum' => 72, 'warning' => 150,
        ];
    }

    public function updateSettings(Request $request)
    {
        $data = $request->validate([
            'maxKb' => 'required|integer|between:1024,20480',
            'formats' => 'required|array|list|min:1',
            'formats.*' => 'distinct|in:png,jpeg,webp,heic,pdf,svg',
        ]);
        DB::transaction(function () use ($data, $request) {
            DB::table('catalog_editor_tools')->insert([
                'kind' => 'settings', 'content' => json_encode($data, JSON_THROW_ON_ERROR),
                'published' => true, 'actor_id' => $request->user()->id,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            LogService::audit($request->user(), 'catalog', 'editor.settings', $data);
        });
        return response()->json(self::settings());
    }

    public function index()
    {
        return response()->json(self::tools(false));
    }

    public function asset(int $id)
    {
        $asset = DB::table('catalog_editor_tools')->where('published', true)->whereNotNull('path')->find($id);
        return $this->fileResponse($asset);
    }

    public function preview(int $id)
    {
        $asset = DB::table('catalog_editor_tools')->whereNotNull('path')->find($id);
        return $this->fileResponse($asset);
    }

    private function fileResponse(?object $asset)
    {
        abort_unless($asset, 404);
        return Storage::disk('catalog_print_files')->response($asset->path, null, [
            'Cache-Control' => 'private, no-store',
            'Content-Type' => $asset->kind === 'font' ? 'font/woff2' : 'image/webp',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function publish(Request $request, int $id)
    {
        DB::transaction(function () use ($request, $id) {
            $changed = DB::table('catalog_editor_tools')->where('id', $id)->where('published', false)
                ->update(['published' => true, 'updated_at' => now()]);
            abort_unless($changed, 404);
            LogService::audit($request->user(), 'catalog', 'editor.publish', ['id' => $id]);
        });
        return response()->json(['id' => $id]);
    }

    public function save(Request $request)
    {
        $data = $request->validate([
            'kind' => 'required|in:font,text,graphic,template',
            'fa' => 'required|string|max:160', 'en' => 'nullable|string|max:160',
            'published' => 'required|boolean', 'license' => 'required_if:kind,font|nullable|string|max:500',
            'commercial' => 'required_if:kind,font|accepted_if:kind,font',
            'category' => 'required_if:kind,graphic|nullable|in:birthday,love,animals,nowruz',
            'keywords' => 'nullable|string|max:250', 'popular' => 'sometimes|boolean',
            'icon' => 'required_if:kind,template|nullable|in:heart,star,flower,cat,cake,sun',
            'accent' => 'nullable|regex:/^#[0-9a-fA-F]{6}$/',
            'arc' => 'nullable|integer|between:-180,180',
            'file' => ['nullable', 'file', 'max:5120', Rule::requiredIf(in_array($request->kind, ['font', 'graphic'], true))],
        ]);
        $path = null;
        $disk = Storage::disk('catalog_print_files');
        if (in_array($data['kind'], ['font', 'graphic'], true)) {
            $file = $request->file('file');
            $bytes = file_get_contents($file->getRealPath());
            if ($data['kind'] === 'font') {
                $header = strlen($bytes) >= 48 ? unpack('Nsignature/Nflavor/Nlength/ncount/nreserved/Nsize', $bytes) : [];
                if (($header['signature'] ?? 0) !== 0x774f4632 || $header['length'] !== strlen($bytes)
                    || !$header['count'] || $header['size'] > 20000000) {
                    throw ValidationException::withMessages(['file' => 'فونت WOFF2 سالم انتخاب کنید.']);
                }
            } else {
                $bytes = \Modules\Catalog\Services\RasterImage::catalogPreview($file);
            }
            $path = 'editor/'.\Illuminate\Support\Str::uuid();
            abort_unless($disk->put($path, $bytes), 500);
        }
        try {
            $id = DB::transaction(function () use ($data, $path, $request) {
                $id = DB::table('catalog_editor_tools')->insertGetId([
                    'kind' => $data['kind'], 'published' => $data['published'], 'path' => $path,
                    'content' => json_encode(collect($data)->except(['file', 'published', 'kind'])->map(
                        fn ($v, $key) => match ($key) {
                            'arc' => (int) $v,
                            'popular' => (bool) $v,
                            default => $v,
                        }
                    ), JSON_THROW_ON_ERROR),
                    'actor_id' => $request->user()->id, 'created_at' => now(), 'updated_at' => now(),
                ]);
                LogService::audit($request->user(), 'catalog', 'editor.tool', ['id' => $id, 'kind' => $data['kind']]);
                return $id;
            });
        } catch (\Throwable $error) {
            if ($path) $disk->delete($path);
            throw $error;
        }
        return response()->json(['id' => $id], 201);
    }
}
