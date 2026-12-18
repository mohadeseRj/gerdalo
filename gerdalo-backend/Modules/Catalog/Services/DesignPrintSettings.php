<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Models\DesignVersion;

final class DesignPrintSettings
{
    public function __construct(private DesignerModelOptions $options) {}

    public function models(string $type): Builder
    {
        return $this->options->eligible($type)->without('variants')->where('raw_status', 'published');
    }

    public function save(DesignVersion $version, DesignerProductType $policy, array $data): void
    {
        $ids = $this->models($policy->getKey())->whereIntegerInRaw('id', $data['model_ids'])->lockForUpdate()->pluck('id');
        if ($ids->count() !== count($data['model_ids'])) {
            throw ValidationException::withMessages(['model_ids' => 'کالاها را از کالاهای خام قابل چاپ همین طرح انتخاب کنید.']);
        }
        $share = (int) $data['share_toman'];
        if ($share < $policy->share_min_toman || $share > $policy->share_max_toman) {
            throw ValidationException::withMessages(['share_toman' => 'سهم طراح باید در بازهٔ مجاز این نوع کالا باشد.']);
        }
        $version->printModels()->sync($ids);
        $version->review_share_toman = $share;
    }
}
