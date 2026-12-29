<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Modules\Users\Models\User;

/** The signed-in buyer of the shop routes, if there is one. */
trait ResolvesBuyer
{
    private function member(Request $request): ?User
    {
        $user = $request->user('api');
        abort_if(!$user && $request->bearerToken(), 401);
        // "Sign out of every device" ends older tokens for the shop too.
        abort_if($user && $request->bearerToken()
            && (int) auth('api')->payload()->get('session_version') !== (int) $user->session_version, 401);
        abort_if($user && (!$user->is_active || !in_array($user->type, ['customer', 'designer'], true)), 403);

        return $user;
    }
}
