<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;
use Modules\Website\Pages\Models\Page;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('pages')) {
            return;
        }

        Page::whereIn('slug', ['privacy-policy', 'terms-conditions'])->delete();
    }

    public function down(): void
    {
        if (! Schema::hasTable('pages')) {
            return;
        }

        $pages = [
            [
                'slug' => 'privacy-policy',
                'title' => 'Privacy Policy',
                'description' => 'How we collect, use, and protect your data.',
                'body' => '<p>Privacy policy content. Edit this in the website admin under Pages.</p>',
                'meta' => null,
            ],
            [
                'slug' => 'terms-conditions',
                'title' => 'Terms & Conditions',
                'description' => 'Terms and conditions of use for this website.',
                'body' => '<p>Terms and conditions content. Edit this in the website admin under Pages.</p>',
                'meta' => null,
            ],
        ];

        foreach ($pages as $data) {
            if (! Page::where('slug', $data['slug'])->exists()) {
                Page::create($data);
            }
        }
    }
};
