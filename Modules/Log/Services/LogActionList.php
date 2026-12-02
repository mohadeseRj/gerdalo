<?php

namespace Modules\Log\Services;

class LogActionList
{
    /**
     * Categories with display labels for filter dropdowns.
     *
     * @return array<int, array{value: string, label: string}>
     */
    public static function categories(): array
    {
        return [
            ['value' => 'auth', 'label' => 'Authentication'],
            ['value' => 'user', 'label' => 'User'],
            ['value' => 'webmaster', 'label' => 'Webmaster'],
            ['value' => 'counterparty', 'label' => 'Counterparty'],
            ['value' => 'help_manual', 'label' => 'Help & manuals'],
            ['value' => 'master_data', 'label' => 'Master data'],
            ['value' => 'website', 'label' => 'Website'],
            ['value' => 'blog', 'label' => 'Blog'],
            ['value' => 'blog_category', 'label' => 'Blog category'],
            ['value' => 'blog_tag', 'label' => 'Blog tag'],
            ['value' => 'blog_comment', 'label' => 'Blog comment'],
            ['value' => 'contact', 'label' => 'Contact'],
            ['value' => 'website_admin', 'label' => 'Website admin'],
            ['value' => 'catalog', 'label' => 'Catalog'],
            ['value' => 'general', 'label' => 'General'],
        ];
    }

    /**
     * All known actions with display labels and category. Frontend can filter by category or build grouped dropdowns.
     *
     * @return array<int, array{value: string, label: string, category: string}>
     */
    public static function actions(): array
    {
        $list = [
            // Auth
            ['value' => 'login.success', 'label' => 'Login success', 'category' => 'auth'],
            ['value' => 'login.failed', 'label' => 'Login failed', 'category' => 'auth'],
            ['value' => 'login', 'label' => 'Sign in attempt', 'category' => 'auth'],
            ['value' => 'created', 'label' => 'Sign in attempt', 'category' => 'auth'],
            ['value' => 'logout', 'label' => 'Logout', 'category' => 'auth'],
            ['value' => 'register', 'label' => 'Registration', 'category' => 'auth'],
            ['value' => 'email.verified', 'label' => 'Email verified', 'category' => 'auth'],
            ['value' => 'email.resend_verification', 'label' => 'Verification email requested', 'category' => 'auth'],
            ['value' => 'password.forgot', 'label' => 'Password reset requested', 'category' => 'auth'],
            ['value' => 'password.reset', 'label' => 'Password reset', 'category' => 'auth'],
            ['value' => 'password.request_code', 'label' => 'Password change code requested', 'category' => 'auth'],
            ['value' => 'password.change', 'label' => 'Password changed', 'category' => 'auth'],
            // Webmaster
            ['value' => 'webmaster.created', 'label' => 'Webmaster created', 'category' => 'webmaster'],
            ['value' => 'webmaster.updated', 'label' => 'Webmaster updated', 'category' => 'webmaster'],
            ['value' => 'webmaster.deleted', 'label' => 'Webmaster deleted', 'category' => 'webmaster'],
            ['value' => 'webmaster.password_changed', 'label' => 'Webmaster password changed', 'category' => 'webmaster'],
            // User
            ['value' => 'user.created', 'label' => 'User created', 'category' => 'user'],
            ['value' => 'user.updated', 'label' => 'User updated', 'category' => 'user'],
            ['value' => 'user.deleted', 'label' => 'User deleted', 'category' => 'user'],
            ['value' => 'user.password_changed', 'label' => 'User password changed', 'category' => 'user'],
            ['value' => 'user.avatar_uploaded', 'label' => 'User avatar uploaded', 'category' => 'user'],
            ['value' => 'user.avatar_deleted', 'label' => 'User avatar removed', 'category' => 'user'],
            // Counterparty
            ['value' => 'counterparty.created', 'label' => 'Counterparty created', 'category' => 'counterparty'],
            ['value' => 'counterparty.updated', 'label' => 'Counterparty updated', 'category' => 'counterparty'],
            ['value' => 'counterparty.deleted', 'label' => 'Counterparty deleted', 'category' => 'counterparty'],
            ['value' => 'counterparty.logo_uploaded', 'label' => 'Counterparty logo uploaded', 'category' => 'counterparty'],
            ['value' => 'counterparty.logo_deleted', 'label' => 'Counterparty logo removed', 'category' => 'counterparty'],
            // Help manual
            ['value' => 'help_manual.created', 'label' => 'Help manual created', 'category' => 'help_manual'],
            ['value' => 'help_manual.updated', 'label' => 'Help manual updated', 'category' => 'help_manual'],
            ['value' => 'help_manual.deleted', 'label' => 'Help manual deleted', 'category' => 'help_manual'],
            ['value' => 'help_manual.sort', 'label' => 'Help manuals reordered', 'category' => 'help_manual'],
            ['value' => 'help_manual_category.created', 'label' => 'Help manual category created', 'category' => 'help_manual'],
            ['value' => 'help_manual_category.updated', 'label' => 'Help manual category updated', 'category' => 'help_manual'],
            ['value' => 'help_manual_category.deleted', 'label' => 'Help manual category deleted', 'category' => 'help_manual'],
            // Master data (generic + common entities)
            ['value' => 'master_data.cache_cleared', 'label' => 'Master data cache cleared', 'category' => 'master_data'],
            // Blog (website editor)
            ['value' => 'blog.created', 'label' => 'Blog post created', 'category' => 'blog'],
            ['value' => 'blog.updated', 'label' => 'Blog post updated', 'category' => 'blog'],
            ['value' => 'blog.deleted', 'label' => 'Blog post deleted', 'category' => 'blog'],
            ['value' => 'blog.photo_uploaded', 'label' => 'Blog photo uploaded', 'category' => 'blog'],
            ['value' => 'blog.photo_deleted', 'label' => 'Blog photo removed', 'category' => 'blog'],
            ['value' => 'blog_category.created', 'label' => 'Blog category created', 'category' => 'blog_category'],
            ['value' => 'blog_category.updated', 'label' => 'Blog category updated', 'category' => 'blog_category'],
            ['value' => 'blog_category.deleted', 'label' => 'Blog category deleted', 'category' => 'blog_category'],
            ['value' => 'blog_tag.created', 'label' => 'Blog tag created', 'category' => 'blog_tag'],
            ['value' => 'blog_tag.updated', 'label' => 'Blog tag updated', 'category' => 'blog_tag'],
            ['value' => 'blog_tag.deleted', 'label' => 'Blog tag deleted', 'category' => 'blog_tag'],
            ['value' => 'blog_comment.approved', 'label' => 'Comment approved', 'category' => 'blog_comment'],
            ['value' => 'blog_comment.rejected', 'label' => 'Comment rejected', 'category' => 'blog_comment'],
            ['value' => 'blog_comment.updated', 'label' => 'Comment updated', 'category' => 'blog_comment'],
            ['value' => 'blog_comment.deleted', 'label' => 'Comment deleted', 'category' => 'blog_comment'],
            ['value' => 'contact.updated', 'label' => 'Contact updated', 'category' => 'contact'],
            ['value' => 'contact.deleted', 'label' => 'Contact deleted', 'category' => 'contact'],
            ['value' => 'website_admin.created', 'label' => 'Website admin created', 'category' => 'website_admin'],
            ['value' => 'website_admin.updated', 'label' => 'Website admin updated', 'category' => 'website_admin'],
            ['value' => 'website_admin.deleted', 'label' => 'Website admin deleted', 'category' => 'website_admin'],
            ['value' => 'translation.published', 'label' => 'Translation published', 'category' => 'catalog'],
            ['value' => 'translation.unpublished', 'label' => 'Translation unpublished', 'category' => 'catalog'],
            ['value' => 'translation.rescheduled', 'label' => 'Translation rescheduled', 'category' => 'catalog'],
        ];

        $mdEntities = [
            'sector' => 'Sector',
            'region' => 'Region',
            'country' => 'Country',
            'role' => 'Role',
            'financing_reason' => 'Financing reason',
            'facility_category' => 'Facility category',
            'facility_type' => 'Facility type',
            'institution_type' => 'Institution type',
            'doc_type' => 'Document type',
            'question_category' => 'Question category',
        ];

        foreach ($mdEntities as $entity => $label) {
            $list[] = ['value' => "{$entity}.created", 'label' => "{$label} created", 'category' => 'master_data'];
            $list[] = ['value' => "{$entity}.updated", 'label' => "{$label} updated", 'category' => 'master_data'];
            $list[] = ['value' => "{$entity}.deleted", 'label' => "{$label} deleted", 'category' => 'master_data'];
            $list[] = ['value' => "{$entity}.bulk_created", 'label' => "{$label}s created in bulk", 'category' => 'master_data'];
            $list[] = ['value' => "{$entity}.sort_order_updated", 'label' => "{$label} sort order updated", 'category' => 'master_data'];
        }

        return $list;
    }

    /**
     * Status values for filter (success / failure).
     *
     * @return array<int, array{value: string, label: string}>
     */
    public static function statuses(): array
    {
        return [
            ['value' => 'success', 'label' => 'Success'],
            ['value' => 'failure', 'label' => 'Failed'],
        ];
    }

    /**
     * User types (actor) for filter.
     *
     * @return array<int, array{value: string, label: string}>
     */
    public static function userTypes(): array
    {
        return [
            ['value' => 'admin', 'label' => 'Admin'],
            ['value' => 'designer', 'label' => 'Designer'],
            ['value' => 'customer', 'label' => 'Customer'],
        ];
    }

    /**
     * Subject types for filter (entity type that was changed).
     *
     * @return array<int, array{value: string, label: string}>
     */
    public static function subjectTypes(): array
    {
        return [
            ['value' => 'user', 'label' => 'User'],
            ['value' => 'counterparty', 'label' => 'Counterparty'],
            ['value' => 'help_manual', 'label' => 'Help manual'],
            ['value' => 'help_manual_category', 'label' => 'Help manual category'],
            ['value' => 'sector', 'label' => 'Sector'],
            ['value' => 'region', 'label' => 'Region'],
            ['value' => 'country', 'label' => 'Country'],
            ['value' => 'role', 'label' => 'Role'],
            ['value' => 'deal_size', 'label' => 'Deal size'],
            ['value' => 'transaction_size', 'label' => 'Transaction size'],
            ['value' => 'currency', 'label' => 'Currency'],
            ['value' => 'unit', 'label' => 'Unit'],
            ['value' => 'sub_sector', 'label' => 'Sub-sector'],
            ['value' => 'facility_ranking', 'label' => 'Facility ranking'],
            ['value' => 'financing_reason', 'label' => 'Financing reason'],
            ['value' => 'facility_category', 'label' => 'Facility category'],
            ['value' => 'facility_type', 'label' => 'Facility type'],
            ['value' => 'institution_type', 'label' => 'Institution type'],
            ['value' => 'doc_type', 'label' => 'Document type'],
            ['value' => 'question_category', 'label' => 'Question category'],
            ['value' => 'blog', 'label' => 'Blog'],
            ['value' => 'blog_category', 'label' => 'Blog category'],
            ['value' => 'blog_tag', 'label' => 'Blog tag'],
            ['value' => 'blog_comment', 'label' => 'Blog comment'],
            ['value' => 'contact', 'label' => 'Contact'],
        ];
    }

    /**
     * Full metadata for logs UI: categories, actions, statuses, user_types, subject_types.
     *
     * @return array{categories: array, actions: array, statuses: array, user_types: array, subject_types: array}
     */
    public static function forApi(): array
    {
        return [
            'categories' => self::categories(),
            'actions' => self::actions(),
            'statuses' => self::statuses(),
            'user_types' => self::userTypes(),
            'subject_types' => self::subjectTypes(),
        ];
    }
}
