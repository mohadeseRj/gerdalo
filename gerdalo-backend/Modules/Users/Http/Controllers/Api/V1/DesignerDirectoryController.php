<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Services\ContentLocale;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Users\Services\DesignerDirectory;
use Modules\Users\Services\PublicDesignerProfile;

final class DesignerDirectoryController
{
    public function __invoke(Request $request, DesignerDirectory $directory): JsonResponse
    {
        $locale = ContentLocale::fromRequest($request);
        $data = $request->validate([
            'page' => ['sometimes', 'integer', 'min:1', 'max:10000'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'sort' => ['sometimes', Rule::in(DesignerDirectory::SORTS)],
            'specialty' => ['sometimes', 'nullable', 'string', 'max:200'],
        ]);
        // Unknown fields are ignored: an old shared link still opens the directory.
        $specialties = array_values(array_intersect(PublicDesignerProfile::SPECIALTIES, explode(',', $data['specialty'] ?? '')));

        return response()->json($directory->page(
            $request, $locale, (int) ($data['page'] ?? 1), trim($data['q'] ?? ''), $data['sort'] ?? 'newest', $specialties,
        ))->header('Cache-Control', 'no-store');
    }
}
