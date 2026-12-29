<?php

namespace Modules\Catalog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Policies\TaxonomyPolicy;
use Modules\Catalog\Services\AdminTranslationService as Translations;

final class SaveTaxonomyRequest extends FormRequest
{
    public ?CatalogTaxonomy $current = null;

    protected function prepareForValidation(): void
    {
        if ($this->has('payload')) {
            $part = Validator::make($this->all(), ['payload' => ['required', 'string', 'json']])->validate();
            $payload = json_decode($part['payload'], true);
            if (!is_array($payload)) {
                throw ValidationException::withMessages(['payload' => 'Expected a JSON object.']);
            }
            $this->merge($payload);
        }
    }

    public function authorize(): bool
    {
        if ($this->route('id')) {
            $this->current = TaxonomyPolicy::visibleTo($this->user(), $this->route('type'))->findOrFail($this->route('id'));
        }

        return true;
    }

    public function rules(): array
    {
        $id = $this->route('id');
        $type = $this->route('type');
        $actor = $this->user();
        $languageCodes = Translations::languages()->pluck('code')->all();
        $rules = Translations::rules($type, $languageCodes);
        if ($id) {
            $rules['translations'][0] = 'sometimes';
        }
        $collection = $type === 'collection';
        // The team only names and stops a designer's collection; its content belongs to the designer (F-455).
        $others = $collection && $actor->isAdmin() && $this->current?->designer_id !== null;
        $gerdalo = $collection && $actor->isAdmin() && !$others ? 'sometimes' : 'prohibited';
        if ($others) {
            $rules = ['translations' => ['prohibited']];
        }
        $rules += [
            'designer_id' => [!$id && $actor->isAdmin() && !$collection ? 'sometimes' : 'prohibited', 'nullable', 'integer', 'min:1'],
            'starts_at' => [$gerdalo, 'nullable', 'date'],
            'ends_at' => [$gerdalo, 'nullable', 'date'],
            'seo' => [$gerdalo, 'nullable', 'array:'.implode(',', $languageCodes)],
            'seo.*' => ['array:title,description'],
            'seo.*.title' => ['nullable', 'string', 'max:255'],
            'seo.*.description' => ['nullable', 'string', 'max:500'],
            'stop_reason' => [$others ? 'required_if_accepted:is_blocked' : 'prohibited', 'nullable', 'string', 'max:500'],
            'version' => [$id ? 'required' : 'prohibited', 'integer', 'min:1'],
            'is_active' => [$actor->isAdmin() && $this->current?->designer_id !== null ? 'prohibited' : 'sometimes', 'boolean'],
            'is_blocked' => [$id && $actor->isAdmin() ? 'sometimes' : 'prohibited', 'boolean'],
            'product_ids' => [$others ? 'prohibited' : 'sometimes', 'array', 'list'],
            'product_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'position' => [$gerdalo, 'integer', 'min:0', 'max:1000000'],
            'image' => [$collection && !$others ? 'sometimes' : 'prohibited', 'file', 'max:'.config('catalog.images.max_kb')],
            'remove_image' => [$collection && !$others ? 'sometimes' : 'prohibited', 'boolean'],
        ];
        if ($others) {
            $rules['is_active'] = ['prohibited'];
        }

        return $rules;
    }
}
