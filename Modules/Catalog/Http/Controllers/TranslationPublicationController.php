<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\{Category, Product, ProductModel};
use Modules\Catalog\Services\AdminTranslationService as Translations;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class TranslationPublicationController
{
    public function change(Request $request, int $id, string $locale)
    {
        $type = $request->route('entityType');
        $request->merge(['locale' => $locale]);
        $data = $request->validate($this->rules() + ['version' => ['required', 'integer', 'min:1']]);

        return response()->json($this->update($request, $type, $id, (int) $data['version'], $data));
    }

    public function bulk(Request $request)
    {
        $type = $request->route('entityType');
        $data = $request->validate($this->rules() + [
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*' => ['required', 'array:id,version'],
            'items.*.id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.version' => ['required', 'integer', 'min:1'],
        ]);
        $results = [];
        foreach ($data['items'] as $item) {
            $id = (int) $item['id'];
            try {
                $results[] = $this->update($request, $type, $id, (int) $item['version'], $data) + ['ok' => true];
            } catch (ValidationException $exception) {
                $results[] = ['id' => $id, 'ok' => false, 'status' => 422, 'errors' => $exception->errors()];
            } catch (ModelNotFoundException) {
                $results[] = ['id' => $id, 'ok' => false, 'status' => 404, 'message' => 'Catalog item not found.'];
            } catch (ConflictHttpException $exception) {
                $results[] = ['id' => $id, 'ok' => false, 'status' => 409, 'message' => $exception->getMessage()];
            }
        }

        return response()->json(['locale' => $data['locale'], 'results' => $results]);
    }

    private function rules(): array
    {
        return [
            'locale' => ['required', 'string', Rule::exists('languages', 'code')->where('is_active', true)],
            'status' => ['required', Rule::in(['draft', 'published'])],
            'published_at' => ['nullable', 'date'],
        ];
    }

    private function update(Request $request, string $type, int $id, int $version, array $data): array
    {
        return DB::transaction(function () use ($request, $type, $id, $version, $data) {
            $class = $type === 'product' ? Product::class : Category::class;
            $owner = $class::query()->lockForUpdate()->findOrFail($id);
            if ($owner->version !== $version) throw new ConflictHttpException('Catalog item changed; reload before editing.');

            $locale = $data['locale'];
            $existing = Translations::map($type, [$id])[$id] ?? [];
            $input = ['status' => $data['status']];
            if (array_key_exists('published_at', $data)) $input['published_at'] = $data['published_at'];
            $changes = Translations::prepare($type, [$locale => $input], $existing);

            $variants = [];
            if ($owner instanceof Product && $owner->product_model_id) {
                ProductModel::query()->lockForUpdate()->findOrFail($owner->product_model_id);
                $variants = Translations::variantsByModel([$owner->product_model_id])[$owner->product_model_id] ?? [];
            }
            Translations::save($request, $owner, $type, $changes, $existing, $variants);
            $owner->version++;
            $owner->save();
            $translation = Translations::map($type, [$id])[$id][$locale];

            return ['id' => $id, 'version' => $owner->version, 'translation' => $translation,
                'missing' => Translations::missing($translation, $variants, $locale)];
        }, 3);
    }
}
