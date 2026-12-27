<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Models\Variant;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;

final class RestockRequests
{
    public static function notify(ProductModel $model, Variant $variant, array $coordinates): void
    {
        $requests = DB::table('catalog_restock_requests')->where('variant_id', $variant->id)->lockForUpdate()->get();
        foreach ($requests as $request) {
            $user = User::marketplace()->where('is_active', true)->find($request->user_id);
            if (!$user) continue;
            NoticePublisher::publish($user, 'restock', [
                'product' => $model->slug,
                'color' => $coordinates['color_key'] ?? '',
                'size' => $coordinates['size_key'] ?? '',
                'raw' => true,
            ]);
            DB::table('catalog_restock_requests')->where('variant_id', $variant->id)->where('user_id', $user->id)->delete();
        }
    }
}
