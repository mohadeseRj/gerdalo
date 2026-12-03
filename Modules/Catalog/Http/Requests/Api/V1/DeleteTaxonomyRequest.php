<?php

namespace Modules\Catalog\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Modules\Catalog\Models\CatalogTaxonomy;
use Modules\Catalog\Policies\TaxonomyPolicy;

final class DeleteTaxonomyRequest extends FormRequest
{
    public CatalogTaxonomy $current;

    public function authorize(): bool
    {
        $this->current = TaxonomyPolicy::visibleTo($this->user(), $this->route('type'))->findOrFail($this->route('id'));

        return true;
    }

    public function rules(): array
    {
        return ['version' => ['required', 'integer', 'min:1']];
    }
}
