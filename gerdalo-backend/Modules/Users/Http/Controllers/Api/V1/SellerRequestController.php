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
        [$step, $completed] = Seller::progress($row, $fields);
        $legacy = array_intersect_key($user->designer_application ?? [], array_flip(['experience', 'plans']));
        $locked = [];
        foreach (['first_name', 'last_name', 'national_id'] as $name) {
            if (!filled($user->$name)) continue;
            if ($user->designer_status === DesignerAccess::REPAIR) {
                $fields[$name] ??= $user->$name;
            } else {
                $locked[] = $name;
                $fields[$name] = $user->$name;
            }
        }
        $fields['gender'] ??= $user->gender;
        $fields['birth_date'] ??= $user->birth_date?->format('Y-m-d');
        $fields['contact_email'] ??= $user->contact_email ?? $user->email;
        $fields['document'] ??= 'card';
        $current = (new DesignerTerms())->current()?->version;
        $fields['terms_version'] ??= $current;
        if ($row && $fields['terms_version'] != $current) {
            $step = 1;
            $completed = 0;
        }
        if (!$row?->submitted_at && ($fields['document'] ?? null) === 'card' && empty($fields['identity_back_file'])) {
            $step = min($step, 2);
            $completed = min($completed, 1);
        }
        if (!$row?->submitted_at || in_array($user->designer_status, [DesignerAccess::REPAIR, DesignerAccess::REJECTED], true)) {
            if (!isset($fields['terms_accepted_at']) && isset($fields['iban']) && $row?->submitted_at) {
                $step = 1;
                $completed = 0;
            }
            unset($fields['iban'], $fields['card'], $fields['holder'], $fields['consent']);
        }
        $decision = $row?->decision_by ? User::find($row->decision_by) : null;
        return [
            'status' => $user->designer_status, 'reason' => $user->designer_rejection_reason,
            'reviewer' => $decision ? trim($decision->first_name.' '.$decision->last_name) : null,
            'phone' => $user->phone, 'locked' => $locked,
            'fields' => $fields, 'revision' => $row?->revision ?? 0, 'step' => $step,
            'completed' => $completed, 'expires' => $row?->expires_at,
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
            'advance' => 'sometimes|boolean', 'flow' => 'sometimes|in:studio', 'fields' => 'present|array',
        ]);
        return DB::transaction(function () use ($request, $input, $submit) {
            $user = User::marketplace()->lockForUpdate()->findOrFail($request->user()->id);
            Seller::assertWritable($user);
            $row = $this->record($user->id, true);
            abort_if($row?->expires_at && $row->expires_at <= now(), 409, 'expired');
            abort_if(($row?->revision ?? 0) !== (int) $input['revision'], 409, 'conflict');
            $stored = Seller::data($row);
            // Legacy clients still send the complete bank section. Studio never accepts those fields.
            $legacy = !isset($input['flow'])
                && !isset($stored['terms_accepted_at']) && array_key_exists('iban', $input['fields']);
            $fields = Seller::clean($user, $input['fields'], $legacy);
            $step = (int) $input['step'];
            $advance = $request->boolean('advance');
            $last = $legacy ? 6 : 5;
            abort_if($step > $last, 422);
            $completed = $legacy ? (int) ($row?->completed ?? 0) : Seller::progress($row, $stored)[1];
            abort_if(!$submit && $step > $completed + 1, 422);
            $through = $submit ? $last : ($advance ? $step : max(0, $step - 1));
            if ($submit) {
                Seller::validateSubmission($user, $fields, $legacy);
            } else {
                for ($i = 1; $i <= $through; $i++) Seller::check($user, $fields, $i, $legacy);
            }
            if (!$legacy) {
                if ($submit && $completed < 4) {
                    throw ValidationException::withMessages(['accept_terms' => 'terms_changed']);
                }
                $fields += array_intersect_key($stored, array_flip(['iban', 'card', 'holder', 'consent']));
                if ($through >= 1) {
                    $accepted = ($stored['terms_version'] ?? null) == $fields['terms_version']
                        ? ($stored['terms_accepted_at'] ?? null) : null;
                    if (!$accepted && ($step !== 1 || !$advance || $submit)) {
                        throw ValidationException::withMessages(['accept_terms' => 'terms_changed']);
                    }
                    $fields['terms_accepted_at'] = $accepted ?? now()->toIso8601String();
                    DB::table('designer_terms_acceptances')->insertOrIgnore(['designer_id' => $user->id,
                        'version' => $fields['terms_version'], 'accepted_at' => now()]);
                }
            }
            if ($through >= ($legacy ? 1 : 2)) {
                $identity = array_intersect_key($fields, array_flip(['first_name', 'last_name', 'national_id', 'birth_date', 'gender']));
                MarketplaceIdentity::apply($user, $identity, $user->designer_status === DesignerAccess::REPAIR);
            }
            $values = [
                'payload' => Crypt::encryptString(json_encode(Seller::preserveLegacyLinks($row, $fields), JSON_THROW_ON_ERROR)),
                'revision' => $input['revision'] + 1, 'updated_at' => now(),
                'step' => $submit ? $last : min($last, $step + (int) $advance),
                'completed' => $submit ? $last : min($last - 1, $through),
                'expires_at' => $submit || $row?->submitted_at ? null : ($row?->expires_at ?? now()->addDays(30)),
            ];
            if ($submit) {
                $user->contact_email = $fields['contact_email'] ?? $user->contact_email;
                $values['submitted_at'] = now();
                $values['reviewer_id'] = $values['opened_at'] = $values['decision_by'] = null;
                if ($legacy) $values['iban_key'] = MarketplaceIdentity::fingerprint($fields['iban']);
                $user->artist_key = filled($fields['artist'] ?? null) ? Seller::nameKey($fields['artist']) : null;
                $previous = array_intersect_key($user->designer_application ?? [], array_flip(['experience', 'plans', 'portfolio']));
                $user->designer_application = ['id' => (string) Str::uuid(), 'submitted_at' => now()->toIso8601String(),
                    'artist' => $fields['artist'] ?? null, 'terms_version' => (int) $fields['terms_version']] + $previous;
                $user->designer_status = DesignerAccess::PENDING;
                $user->designer_rejection_reason = null;
                try {
                    $user->save();
                } catch (\Illuminate\Database\UniqueConstraintViolationException $error) {
                    throw ValidationException::withMessages(['artist' => 'artist_duplicate']);
                }
                if ($legacy) DB::table('designer_terms_acceptances')->insertOrIgnore(['designer_id' => $user->id,
                    'version' => $fields['terms_version'], 'accepted_at' => now()]);
                NoticePublisher::admins('admin_review');
            }
            try {
                DB::table('seller_requests')->updateOrInsert(['user_id' => $user->id], $values + ['created_at' => $row?->created_at ?? now()]);
            } catch (\Illuminate\Database\UniqueConstraintViolationException $error) {
                throw ValidationException::withMessages(['iban' => 'iban_duplicate']);
            }
            $kept = array_filter([$fields['identity_file'] ?? null, $fields['identity_back_file'] ?? null, $fields['avatar'] ?? null, ...($fields['sample_files'] ?? [])]);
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
            || ($kind === 'avatar' && $info[0] !== $info[1]) || ($kind !== 'identity' && !@imagecreatefromstring($bytes))) {
            throw ValidationException::withMessages(['file' => 'file_invalid']);
        }
        if ($kind === 'identity') {
            $bytes = Seller::privateImage($bytes, $info['mime']);
            $size = strlen($bytes);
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
            abort_unless(in_array($file, [$data['identity_file'] ?? null, $data['identity_back_file'] ?? null, $data['avatar'] ?? null, ...($data['sample_files'] ?? [])], true), 404);
            if ($record->kind === 'identity') abort_unless($admin->can('panel.identity.view'), 403);
            LogService::audit($admin, 'user', 'seller.document.view', ['kind' => $record->kind], 'user', $id);
        } elseif ($record->kind === 'identity') {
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
        if (!$actor->can('panel.identity.view')) unset($fields['national_id'], $fields['identity_file'], $fields['identity_back_file'], $fields['birth_date'], $fields['gender']);
        $fields['bank_restricted'] = !empty($fields['iban']) && !$actor->can('panel.iban.view');
        if (!$actor->can('panel.iban.view')) unset($fields['iban'], $fields['card'], $fields['holder']);
        else LogService::audit($actor, 'user', 'seller.bank.view', [], 'user', $id);
        if ($actor->can('panel.identity.view')) LogService::audit($actor, 'user', 'seller.identity.view', [], 'user', $id);
        $fields['accepted_at'] = $fields['terms_accepted_at'] ?? $row->submitted_at;
        unset($fields['terms_accepted_at']);
        return response()->json($fields)->header('Cache-Control', 'private, no-store');
    }
}
