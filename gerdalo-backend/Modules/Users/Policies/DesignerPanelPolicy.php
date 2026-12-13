<?php

namespace Modules\Users\Policies;

use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

final class DesignerPanelPolicy
{
    public static function access(User $user): bool
    {
        return $user->isDesigner() && $user->is_active
            && ($user->hasVerifiedEmail() || ($user->isCustomer() && $user->email === null))
            && $user->designer_status === DesignerAccess::APPROVED && $user->checkPermissionTo(DesignerAccess::PANEL);
    }

    public static function acceptTerms(User $user): bool
    {
        return self::access($user) && $user->checkPermissionTo(DesignerAccess::TERMS);
    }
}
