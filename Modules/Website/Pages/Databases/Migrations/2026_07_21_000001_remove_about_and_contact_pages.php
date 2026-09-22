<?php

use Illuminate\Database\Migrations\Migration;
use Modules\Website\Pages\Models\Page;

return new class extends Migration
{
    public function up(): void
    {
        Page::whereIn('slug', ['about', 'contact'])->delete();
    }

    public function down(): void
    {
        $pages = [
            [
                'slug' => 'about',
                'title' => 'About Us',
                'description' => 'Learn more about our mission and team.',
                'body' => '<h2>About us</h2><p>Tell your story here. This content is managed from the admin Pages section.</p>',
                'meta' => null,
            ],
            [
                'slug' => 'contact',
                'title' => 'Contact',
                'description' => 'Get in touch with us.',
                'body' => '<p>We would love to hear from you. Use the form below or reach us through the channels listed.</p>',
                'meta' => [
                    'email' => 'contact@example.com',
                    'phone' => '',
                    'address' => '',
                    'linkedin' => '',
                ],
            ],
        ];

        foreach ($pages as $data) {
            if (! Page::where('slug', $data['slug'])->exists()) {
                Page::create($data);
            }
        }
    }
};
