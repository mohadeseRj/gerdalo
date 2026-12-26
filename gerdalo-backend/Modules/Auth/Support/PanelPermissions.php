<?php

namespace Modules\Auth\Support;

use Modules\Auth\Models\Permission;
use Modules\Auth\Models\Role;
use Spatie\Permission\PermissionRegistrar;

final class PanelPermissions
{
    public const SECTIONS = [
        'orders' => 'سفارش‌ها', 'custom_orders' => 'طراحی اختصاصی', 'reviews' => 'بررسی‌ها',
        'products' => 'محصولات', 'inventory' => 'موجودی', 'prices' => 'قیمت و تخفیف',
        'users' => 'کاربران', 'designers' => 'طراحان', 'payments' => 'پرداخت و بازگشت وجه',
        'settlements' => 'تسویهٔ طراحان', 'content' => 'محتوا', 'messages' => 'پیام‌ها',
        'reports' => 'گزارش‌ها', 'settings' => 'تنظیمات', 'staff' => 'همکاران',
    ];
    public const ACTIONS = [
        'view' => 'مشاهده', 'create' => 'ایجاد', 'update' => 'ویرایش', 'delete' => 'حذف',
        'approve' => 'تأیید', 'export' => 'خروجی',
    ];

    public static function catalog(): array
    {
        $items = [];
        foreach (self::SECTIONS as $section => $label) {
            foreach (self::ACTIONS as $action => $title) {
                $items[] = ['name' => "panel.$section.$action", 'group' => $label,
                    'display_name' => $title, 'description' => "$title $label"];
            }
        }
        foreach (['identity' => 'مدارک هویتی', 'iban' => 'شبا'] as $type => $label) {
            $items[] = ['name' => "panel.$type.view", 'group' => 'اطلاعات حساس',
                'display_name' => "مشاهدهٔ $label", 'description' => "مشاهدهٔ $label"];
        }
        return $items;
    }

    public static function effective(array $names): array
    {
        $map = [
            'products' => ['catalog.products', 'catalog.categories', 'catalog.variants', 'catalog.images', 'catalog.filters'],
            'inventory' => ['catalog.inventory', 'catalog.variants'],
            'reviews' => ['designers.designs', 'designers.products', 'blog.comments'],
            'designers' => ['designers', 'designers.profile'],
            'content' => ['blog.posts', 'blog.categories', 'blog.tags', 'blog.authors', 'pages', 'seo.data', 'seo.settings', 'seo.redirects', 'catalog.taxonomies'],
            'messages' => ['contact', 'marketplace.notifications'],
            'settings' => ['settings', 'logs'],
            'staff' => ['access.admins', 'access.roles'],
        ];
        $actions = [
            'view' => ['view'], 'create' => ['create', 'send'], 'update' => ['update', 'manage', 'adjust', 'membership', 'image'],
            'delete' => ['delete'], 'approve' => ['approve', 'reject', 'publish', 'moderate', 'reopen', 'enable', 'disable'],
            'export' => ['export'],
        ];
        $allowed = array_fill_keys(PermissionCatalog::names(), true);
        if (in_array('panel.reviews.view', $names, true)) {
            $names[] = 'designers.view';
        }
        if (in_array('panel.reviews.approve', $names, true)) {
            $names = array_merge($names, ['designers.approve', 'designers.reject']);
        }
        if (in_array('panel.messages.create', $names, true)) {
            $names[] = PermissionCatalog::SEND_NOTIFICATIONS;
        }
        foreach ($map as $section => $prefixes) {
            foreach ($actions as $action => $operations) {
                if (!in_array("panel.$section.$action", $names, true)) {
                    continue;
                }
                foreach ($prefixes as $prefix) {
                    foreach ($operations as $operation) {
                        $key = "$prefix.$operation";
                        if (isset($allowed[$key])) {
                            $names[] = $key;
                        }
                    }
                }
            }
        }
        return array_values(array_unique($names));
    }

    public static function install(): void
    {
        $guard = PermissionCatalog::GUARD;
        foreach (PermissionCatalog::all() as $item) {
            Permission::firstOrCreate(['name' => $item['name'], 'guard_name' => $guard], $item);
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        $super = Role::firstOrCreate(['name' => PermissionCatalog::SUPER_ADMIN_ROLE, 'guard_name' => $guard],
            ['display_name' => 'مدیر کل', 'description' => 'همهٔ بخش‌ها']);
        $super->update(['display_name' => 'مدیر کل']);
        $super->givePermissionTo(PermissionCatalog::names());

        $roles = [
            'support' => ['سفارش و پشتیبانی', ['orders', 'custom_orders', 'messages', 'users'], ['contact.', 'blog.comments.', 'marketplace.notifications.']],
            'product-content' => ['محصول و محتوا', ['products', 'inventory', 'reviews', 'content'], ['catalog.', 'blog.posts.', 'blog.categories.', 'blog.tags.', 'blog.authors.', 'seo.', 'pages.', 'designers.designs.', 'designers.products.']],
            'finance' => ['مالی', ['payments', 'prices', 'settlements', 'reports'], []],
        ];
        foreach ($roles as $name => [$title, $sections, $prefixes]) {
            $role = Role::firstOrCreate(['name' => $name, 'guard_name' => $guard],
                ['display_name' => $title, 'description' => $title]);
            if (!$role->wasRecentlyCreated) {
                continue;
            }
            $prefixes = array_merge($prefixes, array_map(fn ($section) => "panel.$section.", $sections));
            $permissions = array_filter(PermissionCatalog::names(), fn ($key) => str($key)->startsWith($prefixes));
            $role->givePermissionTo(['dashboard.view', ...$permissions]);
        }
    }
}
