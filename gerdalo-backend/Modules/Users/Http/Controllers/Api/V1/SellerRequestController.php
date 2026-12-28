<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Catalog\Services\RasterImage;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Notifications\NoticePublisher;
use Modules\Users\Services\SellerRequests as Seller;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;
use Modules\Users\Support\MarketplaceIdentity;

final class SellerRequestController
{
    private function record(int $userId, bool $lock = false): ?object
    {
        return DB::table('seller_requests')->where('user_id', $userId)->lockForUpdate($lock)->first();
    }

    private function state(User $user, ?object $row): array
    {
        $fields = Seller::data($row);
        $legacy = array_intersect_key($user->designer_application ?? [], array_flip(['experience', 'plans', 'portfolio']));
        if (!$row && filled($legacy['portfolio'] ?? null)
            && validator($legacy, ['portfolio' => 'url:http,https|max:500'])->passes()) {
            $fields['samples'] = [$legacy['portfolio']];
        }
        foreach (['first_name', 'last_name', 'national_id'] as $name) {
            if (filled($user->$name)) $fields[$name] = $user->$name;
        }
        $fields['birth_date'] ??= $user->birth_date?->format('Y-m-d');
        $fields['contact_email'] ??= $user->contact_email ?? $user->email;
        $fields['document'] ??= 'card';
        $fields['terms_version'] ??= (new DesignerTerms())->current()?->version;
        $decision = $row?->decision_by ? User::find($row->decision_by) : null;
        return [
            'status' => $user->designer_status, 'reason' => $user->designer_rejection_reason,
            'reviewer' => $decision ? trim($decision->first_name.' '.$decision->last_name) : null,
            'phone' => $user->phone, 'locked' => array_values(array_filter(['first_name', 'last_name', 'national_id'], fn ($k) => filled($user->$k))),
            'fields' => $fields, 'revision' => $row?->revision ?? 0, 'step' => $row?->step ?? 1,
            'completed' => $row?->completed ?? 0, 'expires' => $row?->expires_at,
            'submitted' => $user->designer_application['submitted_at'] ?? null,
            'legacy' => $legacy ?: null, 'has_form' => $row !== null,
            'welcome' => $row && $user->designer_status === DesignerAccess::APPROVED && !$row->congratulated,
        ];
    }

    public function show(Request $request)
    {
        $user = $request->user();
        $row = $this->record($user->id);
        if ($row?->expires_at && $row->expires_at <= now()) {
            Seller::expire();
            $row = $this->record($user->id);
        }
        return response()->json($this->state($user, $row))->header('Cache-Control', 'private, no-store');
    }

    public function checkName(Request $request)
    {
        $name = $request->validate(['artist' => 'required|string|max:30'])['artist'];
        Seller::checkName($request->user(), $name);
        return response()->json(['available' => true]);
    }

    public function welcome(Request $request)
    {
        abort_unless($request->user()->designer_status === DesignerAccess::APPROVED, 403);
        $changed = DB::table('seller_requests')->where('user_id', $request->user()->id)
            ->where('congratulated', false)->update(['congratulated' => true]);
        return response()->json(['show' => (bool) $changed]);
    }

    public function draft(Request $request)
    {
        return $this->persist($request, false);
    }

    public function submit(Request $request)
    {
        return $this->persist($request, true);
    }

    private function persist(Request $request, bool $submit)
    {
        $input = $request->validate([
            'revision' => 'required|integer|min:0', 'step' => 'required|integer|between:1,6',
            'advance' => 'sometimes|boolean', 'fields' => 'present|array',
        ]);
        return DB::transaction(function () use ($request, $input, $submit) {
            $user = User::marketplace()->lockForUpdate()->findOrFail($request->user()->id);
            Seller::assertWritable($user);
            $row = $this->record($user->id, true);
            abort_if($row?->expires_at && $row->expires_at <= now(), 409, 'expired');
            abort_if(($row?->revision ?? 0) !== (int) $input['revision'], 409, 'conflict');
            $fields = Seller::clean($user, $input['fields']);
            $step = (int) $input['step'];
            $advance = $request->boolean('advance');
            $completed = (int) ($row?->completed ?? 0);
            abort_if(!$submit && $step > $completed + 1, 422);
            $through = $submit ? 6 : ($advance ? $step : max(0, $step - 1));
            for ($i = 1; $i <= $through; $i++) Seller::check($user, $fields, $i);
            if ($through >= 1) {
                MarketplaceIdentity::apply($user, array_intersect_key($fields, array_flip(['first_name', 'last_name', 'national_id', 'birth_date'])));
            }
            $values = [
                'payload' => Crypt::encryptString(json_encode($fields, JSON_THROW_ON_ERROR)),
                'revision' => $input['revision'] + 1, 'updated_at' => now(),
                'step' => $submit ? 6 : min(6, $step + (int) $advance),
                'completed' => $submit ? 6 : min(5, $through),
                'expires_at' => $submit || $row?->submitted_at ? null : ($row?->expires_at ?? now()->addDays(30)),
            ];
            if ($submit) {
                $user->contact_email = $fields['contact_email'] ?? $user->contact_email;
                $values['submitted_at'] = now();
                $values['reviewer_id'] = $values['opened_at'] = $values['decision_by'] = null;
                $values['iban_key'] = MarketplaceIdentity::fingerprint($fields['iban']);
                $user->artist_key = Seller::nameKey($fields['artist']);
                $previous = array_intersect_key($user->designer_application ?? [], array_flip(['experience', 'plans', 'portfolio']));
                $user->designer_application = ['id' => (string) Str::uuid(), 'submitted_at' => now()->toIso8601String(),
                    'artist' => $fields['artist'], 'terms_version' => (int) $fields['terms_version']] + $previous;
                $user->designer_status = DesignerAccess::PENDING;
                $user->designer_rejection_reason = null;
                try {
                    $user->save();
                } catch (\Illuminate\Database\UniqueConstraintViolationException $error) {
                    throw ValidationException::withMessages(['artist' => 'artist_duplicate']);
                }
                DB::table('designer_terms_acceptances')->insertOrIgnore(['designer_id' => $user->id,
                    'version' => $fields['terms_version'], 'accepted_at' => now()]);
                NoticePublisher::admins('admin_review');
            }
            try {
                DB::table('seller_requests')->updateOrInsert(['user_id' => $user->id], $values + ['created_at' => $row?->created_at ?? now()]);
            } catch (\Illuminate\Database\UniqueConstraintViolationException $error) {
                throw ValidationException::withMessages(['iban' => 'iban_duplicate']);
            }
            $kept = array_filter([$fields['identity_file'] ?? null, $fields['avatar'] ?? null, ...($fields['sample_files'] ?? [])]);
            $obsolete = DB::table('seller_request_files')->where('user_id', $user->id)->whereNotIn('id', $kept);
            $removed = $obsolete->pluck('id');
            $obsolete->delete();
            DB::afterCommit(fn () => $removed->each(fn ($id) => Seller::disk()->delete(Seller::path($user->id, $id))));
            return response()->json($this->state($user, $this->record($user->id)), $submit ? 201 : 200)
                ->header('Cache-Control', 'private, no-store');
        }, 3);
    }

    public function upload(Request $request)
    {
        $user = $request->user();
        $kind = $request->header('X-File-Kind');
        abort_unless(in_array($kind, ['identity', 'avatar', 'sample'], true), 422);
        $bytes = $request->getContent();
        $size = strlen($bytes);
        $limit = $kind === 'avatar' ? 2097152 : 5242880;
        $info = $size <= $limit ? @getimagesizefromstring($bytes) : false;
        if (!$info || !isset(RasterImage::MIME_EXTENSIONS[$info['mime']]) || $info[0] * $info[1] > 24000000
            || ($kind === 'avatar' && $info[0] !== $info[1]) || !@imagecreatefromstring($bytes)) {
            throw ValidationException::withMessages(['file' => 'file_invalid']);
        }
        $id = (string) Str::uuid();
        $path = Seller::path($user->id, $id);
        DB::transaction(function () use ($user, $id, $kind, $info, $size, $path, $bytes) {
            $owner = User::lockForUpdate()->findOrFail($user->id);
            Seller::assertWritable($owner);
            $row = $this->record($user->id, true);
            abort_if($row?->expires_at && $row->expires_at <= now(), 409, 'expired');
            abort_if(DB::table('seller_request_files')->where('user_id', $owner->id)->count() >= 60, 422);
            if (!$row) DB::table('seller_requests')->insert(['user_id' => $owner->id, 'payload' => Crypt::encryptString('[]'),
                'expires_at' => now()->addDays(30), 'created_at' => now(), 'updated_at' => now()]);
            Seller::disk()->put($path, $bytes);
            DB::table('seller_request_files')->insert(['id' => $id, 'user_id' => $user->id, 'kind' => $kind,
                'mime' => $info['mime'], 'size' => $size, 'created_at' => now(), 'updated_at' => now()]);
        });
        return response()->json(['id' => $id], 201);
    }

    public function ownFile(Request $request, string $file)
    {
        return $this->file($request->user()->id, $file, null);
    }

    public function reviewFile(Request $request, int $id, string $file)
    {
        return $this->file($id, $file, $request->user());
    }

    private function file(int $id, string $file, ?User $admin)
    {
        $record = DB::table('seller_request_files')->where('user_id', $id)->find($file);
        $row = $this->record($id);
        abort_unless($record && $row && (!$row->expires_at || $row->expires_at > now()), 404);
        if ($admin) {
            abort_unless($row->submitted_at, 404);
            $data = Seller::data($row);
            abort_unless(in_array($file, [$data['identity_file'] ?? null, $data['avatar'] ?? null, ...($data['sample_files'] ?? [])], true), 404);
            if ($record->kind === 'identity') abort_unless($admin->can('panel.identity.view'), 403);
            LogService::audit($admin, 'user', 'seller.document.view', ['kind' => $record->kind], 'user', $id);
        } elseif ($record->kind === 'identity' && $row->submitted_at && !$row->decision_by) {
            abort(403);
        }
        return Seller::disk()->response(Seller::path($id, $file), null, ['Content-Type' => $record->mime,
            'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function review(Request $request, int $id)
    {
        $actor = $request->user();
        $row = $this->record($id);
        abort_unless($row?->submitted_at, 404);
        $fields = Seller::data($row);
        if (!$actor->can('panel.identity.view')) unset($fields['national_id'], $fields['identity_file'], $fields['birth_date']);
        if (!$actor->can('panel.iban.view')) unset($fields['iban'], $fields['card'], $fields['holder']);
        else LogService::audit($actor, 'user', 'seller.bank.view', [], 'user', $id);
        if ($actor->can('panel.identity.view')) LogService::audit($actor, 'user', 'seller.identity.view', [], 'user', $id);
        $fields['accepted_at'] = $row->submitted_at;
        return response()->json($fields)->header('Cache-Control', 'private, no-store');
    }
}
