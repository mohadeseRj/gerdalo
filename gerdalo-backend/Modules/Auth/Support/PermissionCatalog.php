<?php

namespace Modules\Auth\Support;

use Modules\Catalog\Policies\TaxonomyPolicy;
use Modules\Users\Support\DesignerAccess;

class PermissionCatalog
{
    public const GUARD = 'api';

    public const SUPER_ADMIN_ROLE = 'super-admin';
    public const SEND_NOTIFICATIONS = 'marketplace.notifications.send';

    public static function viewerIsSuperAdmin(): bool
    {
        $user = auth()->user();

        return $user !== null && $user->hasRole(self::SUPER_ADMIN_ROLE);
    }

    /**
     * @return list<array{name: string, display_name: string, group: string, description: string}>
     */
    public static function all(): array
    {
        $designers = DesignerAccess::permissions() + DesignerAccess::profilePermissions()
            + DesignerAccess::designPermissions() + DesignerAccess::productReviewPermissions() + DesignerAccess::designReviewPermissions();
        return [
            ...PanelPermissions::catalog(),
            [
                'name' => self::SEND_NOTIFICATIONS,
                'display_name' => 'Send marketplace notifications',
                'group' => 'Notifications',
                'description' => 'Send in-app messages to all or selected marketplace users.',
            ],
            ...array_map(
                fn ($name, $label) => ['name' => $name, 'display_name' => $label, 'group' => 'Catalog', 'description' => $label],
                array_keys(TaxonomyPolicy::PERMISSIONS),
                array_values(TaxonomyPolicy::PERMISSIONS),
            ),
            ...array_map(
                fn ($name, $label) => ['name' => $name, 'display_name' => $label, 'group' => 'Designers', 'description' => $label],
                array_keys($designers),
                array_values($designers),
            ),
            ['name' => 'catalog.filters.manage', 'display_name' => 'Manage catalog filter configuration', 'group' => 'Catalog', 'description' => 'Manage public catalog filters and their assigned sections.'],
            ['name' => 'catalog.products.view', 'display_name' => 'View catalog products', 'group' => 'Catalog', 'description' => 'List products and variants.'],
            ['name' => 'catalog.products.create', 'display_name' => 'Create catalog products', 'group' => 'Catalog', 'description' => 'Create products and translations.'],
            ['name' => 'catalog.products.update', 'display_name' => 'Edit catalog products', 'group' => 'Catalog', 'description' => 'Edit products with optimistic locking.'],
            ['name' => 'catalog.products.publish', 'display_name' => 'Publish catalog product translations', 'group' => 'Catalog', 'description' => 'Publish, unpublish and schedule product translations.'],
            ['name' => 'catalog.variants.view', 'display_name' => 'View variants', 'group' => 'Catalog', 'description' => 'View variants and inventory history.'],
            ['name' => 'catalog.variants.manage', 'display_name' => 'Manage variants', 'group' => 'Catalog', 'description' => 'Create and edit variants.'],
            ['name' => 'catalog.inventory.adjust', 'display_name' => 'Adjust inventory', 'group' => 'Catalog', 'description' => 'Adjust stock with an audited reason.'],
            ['name' => 'catalog.images.view', 'display_name' => 'View product images', 'group' => 'Catalog', 'description' => 'View product images and localized alt text.'],
            ['name' => 'catalog.images.manage', 'display_name' => 'Manage product images', 'group' => 'Catalog', 'description' => 'Upload, replace, reorder and remove product images.'],
            ['name' => 'catalog.categories.view', 'display_name' => 'View catalog categories', 'group' => 'Catalog', 'description' => 'List catalog categories and translations.'],
            ['name' => 'catalog.categories.create', 'display_name' => 'Create catalog categories', 'group' => 'Catalog', 'description' => 'Create catalog categories and translations.'],
            ['name' => 'catalog.categories.update', 'display_name' => 'Edit catalog categories', 'group' => 'Catalog', 'description' => 'Edit category translations, status, and order.'],
            ['name' => 'catalog.categories.publish', 'display_name' => 'Publish catalog category translations', 'group' => 'Catalog', 'description' => 'Publish, unpublish and schedule category translations.'],
            ['name' => 'catalog.languages.view', 'display_name' => 'View languages', 'group' => 'Catalog', 'description' => 'List configured content languages.'],
            ['name' => 'catalog.languages.create', 'display_name' => 'Create languages', 'group' => 'Catalog', 'description' => 'Add content languages.'],
            ['name' => 'catalog.languages.update', 'display_name' => 'Edit languages', 'group' => 'Catalog', 'description' => 'Edit language metadata, status, order, and default.'],
            ['name' => 'catalog.languages.delete', 'display_name' => 'Delete languages', 'group' => 'Catalog', 'description' => 'Delete unused non-default languages.'],
            // Dashboard
            [
                'name' => 'dashboard.view',
                'display_name' => 'View dashboard',
                'group' => 'Dashboard',
                'description' => 'Open the website CMS dashboard home.',
            ],

            // Access
            [
                'name' => 'access.admins.view',
                'display_name' => 'View admins',
                'group' => 'Access',
                'description' => 'List and open website admin accounts in the CMS.',
            ],
            [
                'name' => 'access.admins.create',
                'display_name' => 'Create admins',
                'group' => 'Access',
                'description' => 'Add new website admin accounts and assign roles.',
            ],
            [
                'name' => 'access.admins.update',
                'display_name' => 'Edit admins',
                'group' => 'Access',
                'description' => 'Update admin profile details, status, and assigned roles.',
            ],
            [
                'name' => 'access.admins.delete',
                'display_name' => 'Delete admins',
                'group' => 'Access',
                'description' => 'Remove website admin accounts (except your own).',
            ],
            [
                'name' => 'access.roles.view',
                'display_name' => 'View roles',
                'group' => 'Access',
                'description' => 'Browse roles and see which permissions each role includes.',
            ],
            [
                'name' => 'access.roles.create',
                'display_name' => 'Create roles',
                'group' => 'Access',
                'description' => 'Create new roles and choose their permissions.',
            ],
            [
                'name' => 'access.roles.update',
                'display_name' => 'Edit roles',
                'group' => 'Access',
                'description' => 'Rename roles, update descriptions, and change assigned permissions.',
            ],
            [
                'name' => 'access.roles.delete',
                'display_name' => 'Delete roles',
                'group' => 'Access',
                'description' => 'Delete roles that are no longer needed.',
            ],

            // Blog
            [
                'name' => 'blog.posts.view',
                'display_name' => 'View blog posts',
                'group' => 'Blog',
                'description' => 'List and open blog posts in the CMS.',
            ],
            [
                'name' => 'blog.posts.create',
                'display_name' => 'Create blog posts',
                'group' => 'Blog',
                'description' => 'Create new blog posts and upload inline images.',
            ],
            [
                'name' => 'blog.posts.update',
                'display_name' => 'Edit blog posts',
                'group' => 'Blog',
                'description' => 'Update posts, cover photos, and post FAQs.',
            ],
            [
                'name' => 'blog.posts.publish',
                'display_name' => 'Publish blog posts',
                'group' => 'Blog',
                'description' => 'Publish, schedule, and unpublish blog posts.',
            ],
            [
                'name' => 'blog.posts.delete',
                'display_name' => 'Delete blog posts',
                'group' => 'Blog',
                'description' => 'Delete blog posts from the CMS.',
            ],
            [
                'name' => 'blog.categories.view',
                'display_name' => 'View blog categories',
                'group' => 'Blog',
                'description' => 'List and open blog categories.',
            ],
            [
                'name' => 'blog.categories.create',
                'display_name' => 'Create blog categories',
                'group' => 'Blog',
                'description' => 'Add new blog categories.',
            ],
            [
                'name' => 'blog.categories.update',
                'display_name' => 'Edit blog categories',
                'group' => 'Blog',
                'description' => 'Update existing blog categories.',
            ],
            [
                'name' => 'blog.categories.delete',
                'display_name' => 'Delete blog categories',
                'group' => 'Blog',
                'description' => 'Delete blog categories.',
            ],
            [
                'name' => 'blog.tags.view',
                'display_name' => 'View blog tags',
                'group' => 'Blog',
                'description' => 'List and open blog tags.',
            ],
            [
                'name' => 'blog.tags.create',
                'display_name' => 'Create blog tags',
                'group' => 'Blog',
                'description' => 'Add new blog tags.',
            ],
            [
                'name' => 'blog.tags.update',
                'display_name' => 'Edit blog tags',
                'group' => 'Blog',
                'description' => 'Update existing blog tags.',
            ],
            [
                'name' => 'blog.tags.delete',
                'display_name' => 'Delete blog tags',
                'group' => 'Blog',
                'description' => 'Delete blog tags.',
            ],
            [
                'name' => 'blog.authors.view',
                'display_name' => 'View blog authors',
                'group' => 'Blog',
                'description' => 'List and open blog author profiles.',
            ],
            [
                'name' => 'blog.authors.create',
                'display_name' => 'Create blog authors',
                'group' => 'Blog',
                'description' => 'Add new blog author profiles.',
            ],
            [
                'name' => 'blog.authors.update',
                'display_name' => 'Edit blog authors',
                'group' => 'Blog',
                'description' => 'Update blog author profiles and photos.',
            ],
            [
                'name' => 'blog.authors.delete',
                'display_name' => 'Delete blog authors',
                'group' => 'Blog',
                'description' => 'Delete blog author profiles.',
            ],
            [
                'name' => 'blog.comments.view',
                'display_name' => 'View blog comments',
                'group' => 'Blog',
                'description' => 'List and open blog comments awaiting moderation.',
            ],
            [
                'name' => 'blog.comments.moderate',
                'display_name' => 'Moderate blog comments',
                'group' => 'Blog',
                'description' => 'Approve, reject, or edit blog comments.',
            ],
            [
                'name' => 'blog.comments.delete',
                'display_name' => 'Delete blog comments',
                'group' => 'Blog',
                'description' => 'Soft-delete blog comments from the CMS.',
            ],

            // Pages
            [
                'name' => 'pages.view',
                'display_name' => 'View pages',
                'group' => 'Pages',
                'description' => 'List and open CMS pages.',
            ],
            [
                'name' => 'pages.update',
                'display_name' => 'Edit pages',
                'group' => 'Pages',
                'description' => 'Update page content and photos.',
            ],

            // Contact
            [
                'name' => 'contact.view',
                'display_name' => 'View contact forms',
                'group' => 'Contact',
                'description' => 'List and open contact form submissions.',
            ],
            [
                'name' => 'contact.update',
                'display_name' => 'Edit contact forms',
                'group' => 'Contact',
                'description' => 'Mark submissions as read/replied and add notes.',
            ],
            [
                'name' => 'contact.delete',
                'display_name' => 'Delete contact forms',
                'group' => 'Contact',
                'description' => 'Delete contact form submissions.',
            ],

            // SEO
            [
                'name' => 'seo.data.view',
                'display_name' => 'View SEO data',
                'group' => 'SEO',
                'description' => 'View static page SEO, patterns, and overrides.',
            ],
            [
                'name' => 'seo.data.update',
                'display_name' => 'Edit SEO data',
                'group' => 'SEO',
                'description' => 'Update static page SEO, patterns, and overrides.',
            ],
            [
                'name' => 'seo.settings.view',
                'display_name' => 'View SEO settings',
                'group' => 'SEO',
                'description' => 'View global SEO settings and favicon.',
            ],
            [
                'name' => 'seo.settings.update',
                'display_name' => 'Edit SEO settings',
                'group' => 'SEO',
                'description' => 'Update global SEO settings and favicon.',
            ],
            [
                'name' => 'seo.redirects.view',
                'display_name' => 'View SEO redirects',
                'group' => 'SEO',
                'description' => 'List and open URL redirects.',
            ],
            [
                'name' => 'seo.redirects.create',
                'display_name' => 'Create SEO redirects',
                'group' => 'SEO',
                'description' => 'Add new URL redirects.',
            ],
            [
                'name' => 'seo.redirects.update',
                'display_name' => 'Edit SEO redirects',
                'group' => 'SEO',
                'description' => 'Update existing URL redirects.',
            ],
            [
                'name' => 'seo.redirects.delete',
                'display_name' => 'Delete SEO redirects',
                'group' => 'SEO',
                'description' => 'Delete URL redirects.',
            ],

            ['name' => 'settings.view', 'display_name' => 'View settings', 'group' => 'Settings', 'description' => 'View marketplace settings.'],
            ['name' => 'settings.update', 'display_name' => 'Edit settings', 'group' => 'Settings', 'description' => 'Change marketplace settings.'],

            // Logs
            [
                'name' => 'logs.view',
                'display_name' => 'View activity logs',
                'group' => 'Logs',
                'description' => 'Browse CMS activity logs and action lists.',
            ],
        ];
    }

    /**
     * @return list<string>
     */
    public static function names(): array
    {
        return array_column(self::all(), 'name');
    }

    /**
     * @return list<string>
     */
    public static function namesInGroups(array $groups): array
    {
        return collect(self::all())
            ->whereIn('group', $groups)
            ->pluck('name')
            ->values()
            ->all();
    }

    /**
     * @return list<string>
     */
    public static function contentEditorPermissions(): array
    {
        $allowed = [
            'dashboard.view',
            'blog.posts.view', 'blog.posts.create', 'blog.posts.update', 'blog.posts.publish',
            'blog.categories.view', 'blog.categories.create', 'blog.categories.update',
            'blog.tags.view', 'blog.tags.create', 'blog.tags.update',
            'blog.authors.view', 'blog.authors.create', 'blog.authors.update',
            'blog.comments.view', 'blog.comments.moderate',
            'pages.view', 'pages.update',
            'contact.view', 'contact.update',
        ];

        return array_values(array_intersect(self::names(), $allowed));
    }

    /**
     * @return list<string>
     */
    public static function seoManagerPermissions(): array
    {
        return array_values(array_unique(array_merge(
            ['dashboard.view'],
            self::namesInGroups(['SEO'])
        )));
    }
}
