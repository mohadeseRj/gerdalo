<?php

namespace Modules\Users\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Media\Models\Media;
use Modules\Users\Http\Controllers\Api\V1\SellerGuideController;
use Modules\Users\Models\User;

final class SellerApproval
{
    public static function apply(User $owner, ?object $row): void
    {
        $amount = SellerGuideController::amount();
        DB::table('seller_registration_debts')->insertOrIgnore([
            'user_id' => $owner->id, 'application_id' => $owner->designer_application['id'] ?? null,
            'amount_toman' => $amount, 'remaining_toman' => $amount, 'created_at' => now(),
        ]);
        if (!$row?->submitted_at) return;
        $fields = SellerRequests::data($row);
        $owner->artist_specialties = $fields['specialties'];
        $owner->guide_consent = $fields['consent'] ?? false;
        $owner->designer_profile_version++;
        if (!empty($fields['avatar'])) {
            $bytes = SellerRequests::disk()->get(SellerRequests::path($owner->id, $fields['avatar']));
            $image = imagecreatefromstring($bytes);
            $name = Str::uuid().'.webp';
            ob_start();
            imagewebp($image, null, 90);
            $output = ob_get_clean();
            abort_unless(Storage::disk('public')->put('avatars/'.$name, $output), 500);
            $owner->avatar_id = Media::create([
                'user_id' => $owner->id, 'filename' => $name, 'original_filename' => $name,
                'type' => Media::TYPE_IMAGE, 'disk' => 'public', 'path' => 'avatars/'.$name, 'is_private' => false,
                'mime_type' => 'image/webp', 'size' => strlen($output), 'width' => imagesx($image), 'height' => imagesy($image),
            ])->id;
        }
        $owner->save();
        if (blank($fields['artist'] ?? null)) {
            DesignerDirectory::invalidate();
            return;
        }
        $slug = DesignerSlugs::fromName($fields['artist'], $owner->id);
        DesignerSlugs::remember($owner->id, 'fa', DB::table('content_translations')
            ->where(['designer_id' => $owner->id, 'locale' => 'fa'])->value('slug'), $slug);
        DB::table('content_translations')->updateOrInsert(['designer_id' => $owner->id, 'locale' => 'fa'], [
            'entity_type' => 'designer', 'name' => $fields['artist'], 'slug' => $slug,
            'description' => nl2br(e($fields['bio'] ?? '')), 'status' => 'published',
            'published_at' => now(),
        ]);
        DesignerDirectory::invalidate();
    }
}
