<?php

namespace Modules\Website\SEO\Databases\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class SeoStaticPagesSeeder extends Seeder
{
    public static array $staticSlugs = [
        'homepage',
        'about',
        'contact',
        'blog-parent',
        'sign-in',
        'sign-up',
        'forgot-password',
        'reset-password',
        'confirm-email',
    ];

    /** Auth-related pages must not be indexable (avoids leaking private entry points). */
    public static array $nonIndexableSlugs = [
        'sign-in',
        'sign-up',
        'forgot-password',
        'reset-password',
        'confirm-email',
    ];

    /** Default SEO title and description per static page. */
    public static array $defaults = [
        'homepage' => [
            'seo_title' => 'Home',
            'seo_description' => 'Welcome to our website. Discover our services and get in touch.',
        ],
        'about' => [
            'seo_title' => 'About Us',
            'seo_description' => 'Learn about our mission, team, and what we do.',
        ],
        'contact' => [
            'seo_title' => 'Contact',
            'seo_description' => 'Get in touch with our team. We are here to help with your inquiries.',
        ],
        'blog-parent' => [
            'seo_title' => 'Blog',
            'seo_description' => 'Articles, insights, and updates from our team.',
        ],
        'sign-in' => [
            'seo_title' => 'Sign In',
            'seo_description' => 'Sign in to your account to access your dashboard.',
        ],
        'sign-up' => [
            'seo_title' => 'Sign Up',
            'seo_description' => 'Create your account to get started.',
        ],
        'forgot-password' => [
            'seo_title' => 'Forgot Password',
            'seo_description' => 'Reset your account password. Enter your email to receive a reset link.',
        ],
        'reset-password' => [
            'seo_title' => 'Reset Password',
            'seo_description' => 'Set a new password for your account.',
        ],
        'confirm-email' => [
            'seo_title' => 'Confirm Email',
            'seo_description' => 'Confirm your email address to complete your account registration.',
        ],
    ];

    public function run(): void
    {
        $now = now();
        foreach (self::$staticSlugs as $slug) {
            $defaults = self::$defaults[$slug] ?? ['seo_title' => null, 'seo_description' => null];
            $isIndexable = ! in_array($slug, self::$nonIndexableSlugs, true);
            $exists = DB::table('seo_static_pages')->where('slug', $slug)->exists();
            if (! $exists) {
                DB::table('seo_static_pages')->insert([
                    'slug' => $slug,
                    'seo_title' => $defaults['seo_title'],
                    'seo_description' => $defaults['seo_description'],
                    'is_indexable' => $isIndexable,
                    'canonical_url' => null,
                    'include_sitename' => $slug !== 'blog-parent',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            } else {
                $row = DB::table('seo_static_pages')->where('slug', $slug)->first();
                $updates = [];
                if (empty($row->seo_title)) {
                    $updates['seo_title'] = $defaults['seo_title'];
                }
                if (empty($row->seo_description)) {
                    $updates['seo_description'] = $defaults['seo_description'];
                }
                if (! $isIndexable && (bool) $row->is_indexable) {
                    $updates['is_indexable'] = false;
                }
                if ($updates !== []) {
                    $updates['updated_at'] = $now;
                    DB::table('seo_static_pages')->where('slug', $slug)->update($updates);
                }
            }
        }
    }
}
