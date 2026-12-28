<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Catalog\Models\DesignerProductType;
use Modules\Catalog\Services\DesignFiles;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;

final class StudioBrandController
{
    private function account(Request $request): User
    {
        $key = \Modules\Users\Services\SellerRequests::nameKey('گردالو');
        $account = User::where('artist_key', $key)->where('position', 'studio-brand')->first();
        abort_unless($account && DesignerAccess::allowsPanel($account), 403);
        $request->setUserResolver(fn () => $account);
        return $account;
    }

    public function activate(Request $request, DesignerTerms $terms)
    {
        $input = $request->validate(['version' => 'required|integer', 'accept' => 'accepted']);
        $admin = $request->user();
        return DB::transaction(function () use ($admin, $terms, $input) {
            $key = \Modules\Users\Services\SellerRequests::nameKey('گردالو');
            $account = User::withTrashed()->where('artist_key', $key)->lockForUpdate()->first();
            if (!$account) {
                $account = new User(['first_name' => 'گردالو', 'last_name' => '', 'type' => 'customer',
                    'position' => 'studio-brand', 'is_active' => true, 'password' => bcrypt(Str::random(64))]);
                $account->forceFill(['artist_key' => $key, 'designer_status' => 'approved'])->save();
                $account->assignRole('designer');
                DB::table('content_translations')->insert(['entity_type' => 'designer', 'designer_id' => $account->id,
                    'locale' => 'fa', 'name' => 'گردالو', 'slug' => 'gerdalo-'.$account->id, 'status' => 'published', 'published_at' => now()]);
            }
            abort_unless($account->position === 'studio-brand' && !$account->trashed(), 409);
            $terms->accept($account, $input['version']);
            LogService::audit($admin, 'catalog', 'studio.brand.terms', ['version' => $input['version']], 'user', $account->id);
            return response()->noContent();
        });
    }

    public function terms(DesignerTerms $terms)
    {
        return response()->json($terms->current());
    }

    public function upload(Request $request, DesignFiles $files)
    {
        $owner = $this->account($request);
        $input = $request->validate(['file' => 'required|file', 'product_type' => 'required|string']);
        $version = $files->upload($owner, DesignerProductType::findOrFail($input['product_type']), $input['file'], null, false);
        return response()->json(['data' => $version], 201);
    }

    public function options(Request $request, StudioWorkController $studio)
    {
        $this->account($request);
        return $studio->options($request);
    }

    public function save(Request $request, StudioWorkController $studio, ?int $id = null)
    {
        $actor = $request->user();
        $this->account($request);
        $result = $studio->save($request, $id);
        LogService::audit($actor, 'catalog', 'studio.brand.save', [], 'studio_work', $result->getData()->id);
        return $result;
    }

    public function submit(Request $request, StudioWorkController $studio, int $id)
    {
        $actor = $request->user();
        $this->account($request);
        $result = $studio->action($request, $id, 'submit');
        LogService::audit($actor, 'catalog', 'studio.brand.submit', [], 'studio_work', $id);
        return $result;
    }
}
