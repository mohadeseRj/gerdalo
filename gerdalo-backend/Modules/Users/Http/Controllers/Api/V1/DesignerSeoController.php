<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Catalog\Services\RasterImage;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Services\DesignerSeo;
use Modules\Website\Pages\Services\SiteContent;

/** Admin texts and share image of a designer page (F-443). */
final class DesignerSeoController extends Controller
{
    public function show(string $id): JsonResponse
    {
        User::query()->designers()->findOrFail($id);

        return $this->panelData((object) DesignerSeo::overrides((int) $id));
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $owner = User::query()->designers()->findOrFail($id);
        $rules = ['seo' => ['required', 'array:fa,en']];
        foreach (['fa', 'en'] as $locale) {
            $rules["seo.$locale"] = ['sometimes', 'array:title,description,image'];
            $rules["seo.$locale.title"] = ['nullable', 'string', 'max:120'];
            $rules["seo.$locale.description"] = ['nullable', 'string', 'max:320'];
            $rules["seo.$locale.image"] = ['nullable', 'string', 'regex:'.SiteContent::MEDIA];
        }
        $data = $request->validate($rules);
        DesignerSeo::save($owner->id, $data['seo']);
        LogService::audit($request->user(), 'user', 'designer.seo', [], 'user', $owner->id);

        return $this->show($id);
    }

    public function image(Request $request): JsonResponse
    {
        $request->validate(['image' => ['required', 'file', 'max:5120']]);
        $name = Str::uuid().'.webp';
        abort_unless(Storage::disk('public')->put('site/'.$name, RasterImage::catalogPreview($request->file('image'))), 500);

        return response()->json(['url' => '/api/v1/site-media/'.$name], 201);
    }
}
