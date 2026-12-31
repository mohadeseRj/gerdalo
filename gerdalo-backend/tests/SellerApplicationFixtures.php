<?php

namespace Tests;

use Illuminate\Support\Facades\Storage;
use Modules\Users\Models\User;

trait SellerApplicationFixtures
{
    private function sellerSubmission(User $buyer): array
    {
        Storage::fake('designer_files');
        $this->actingAs($buyer, 'api');
        $fields = $this->fields($this->file());
        $fields['holder'] = $buyer->first_name.' '.$buyer->last_name;

        return ['fields' => $fields, 'revision' => 0, 'step' => 1];
    }

    private function file(bool $back = false): string
    {
        $im = imagecreatetruecolor(50, 50);
        if ($back) imagesetpixel($im, 0, 0, 0xffffff);
        ob_start();
        imagepng($im);
        $bytes = ob_get_clean();
        return $this->call('POST', '/api/fa/v1/account/seller-application'.'/files', [], [], [], [
            'CONTENT_TYPE' => 'application/octet-stream', 'HTTP_X_FILE_KIND' => 'identity',
        ], $bytes)->assertCreated()->json('id');
    }

    private function fields(string $file): array
    {
        $province = (new \Modules\Users\Support\IranAddressLocations())->all()[0];
        $digits = '0000000000000000000001';
        $check = 98 - ((int) substr($digits, -8).'182700') % 97;
        return ['national_id' => '1234567891', 'birth_date' => now()->subYears(16)->toDateString(),
            'document' => 'birth', 'identity_file' => $file, 'iban' => 'IR'.str_pad((string) $check, 2, '0', STR_PAD_LEFT).$digits,
            'card' => '1234567890123456', 'holder' => 'نام خانوادگی', 'province_id' => $province['id'],
            'city_id' => $province['cities'][0]['id'], 'postal_code' => '1234567890', 'address_line' => 'نشانی آزمایشی برای بررسی',
            'artist' => 'طرح آبی', 'experience' => 'beginner', 'specialties' => ['logo'], 'terms_version' => 1,
            'accept_terms' => true, 'accept_accuracy' => true, 'accept_rights' => true];
    }
}
