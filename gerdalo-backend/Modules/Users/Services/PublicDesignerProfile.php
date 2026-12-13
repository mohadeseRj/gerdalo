<?php

namespace Modules\Users\Services;

use App\Services\ContentLocale;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

final class PublicDesignerProfile
{
    public static function query(ContentLocale $locale): Builder
    {
        // Disabled accounts keep their existing public profile and out-of-stock products.
        $query = DB::table('users')->whereIn('users.type', [User::TYPE_CUSTOMER, User::TYPE_DESIGNER])->whereNull('users.deleted_at')
            ->whereIn('users.designer_status', [DesignerAccess::APPROVED, DesignerAccess::DISABLED]);
        $locale->join($query, 'designer', 'users.id', 'dt');

        return $query;
    }
}
