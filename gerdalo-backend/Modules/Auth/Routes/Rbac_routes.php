<?php

use Illuminate\Support\Facades\Route;
use Modules\Auth\Http\Controllers\Api\V1\PermissionController;
use Modules\Auth\Http\Controllers\Api\V1\RoleController;

Route::group([
    'prefix' => 'api/{lang}/v1/website',
    'middleware' => ['auth:api', 'check-user-type:admin'],
    'where' => ['lang' => '[a-z]{2}'],
], function () {
    Route::get('panel/users', function (\Illuminate\Http\Request $request) {
        $data = $request->validate(['q' => 'required|string|max:100']);
        $query = \Modules\Users\Models\User::marketplace();
        foreach (explode(' ', \App\Support\InputText::normalize($data['q'])) as $word) {
            $pattern = '%'.strtr($word, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $query->where(function ($search) use ($pattern) {
                foreach (['first_name', 'last_name', 'phone'] as $field) {
                    $search->orWhereRaw("$field LIKE ? ESCAPE '!'", [$pattern]);
                }
            });
        }
        return response()->json(['data' => $query->limit(20)->get(['id', 'first_name', 'last_name', 'phone'])])
            ->header('Cache-Control', 'private, no-store');
    })->middleware('permission:panel.users.view');
    Route::get('roles', [RoleController::class, 'index'])
        ->middleware('permission:access.roles.view|access.admins.create|access.admins.update');
    Route::post('roles', [RoleController::class, 'store'])->middleware(['permission:access.roles.create', 'role:super-admin']);
    Route::get('roles/{id}', [RoleController::class, 'show'])->where('id', '[0-9]+')->middleware('permission:access.roles.view');
    Route::put('roles/{id}', [RoleController::class, 'update'])->where('id', '[0-9]+')->middleware(['permission:access.roles.update', 'role:super-admin']);
    Route::delete('roles/{id}', [RoleController::class, 'destroy'])->where('id', '[0-9]+')->middleware(['permission:access.roles.delete', 'role:super-admin']);

    Route::get('permissions', [PermissionController::class, 'index'])
        ->middleware('permission:access.roles.create|access.roles.update');
});
