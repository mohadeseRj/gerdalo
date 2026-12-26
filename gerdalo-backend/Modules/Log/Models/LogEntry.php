<?php

namespace Modules\Log\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Modules\Log\Services\LogResolutionService;

class LogEntry extends Model
{
    protected static function booted(): void
    {
        $reject = static fn () => throw new \LogicException('Log entries are append-only.');
        static::updating($reject);
        static::deleting($reject);
    }

    public const UPDATED_AT = null;

    protected $table = 'logs';

    /**
     * Optional ID→name maps for readable_changes (set by LogRepo to avoid N+1).
     *
     * @var array<string, array<int, string>>
     */
    protected array $resolutionMaps = [];

    protected $fillable = [
        'type',
        'category',
        'action',
        'description',
        'actor_id',
        'actor_name',
        'actor_type',
        'user_type',
        'subject_type',
        'subject_id',
        'request_method',
        'request_path',
        'request_route_name',
        'ip',
        'user_agent',
        'status',
        'http_status',
        'meta',
    ];

    protected $casts = [
        'meta' => 'array',
        'subject_id' => 'integer',
        'actor_id' => 'integer',
        'http_status' => 'integer',
    ];

    protected $hidden = ['subject'];

    protected $appends = ['readable_summary', 'readable_changes', 'readable_path', 'subject_display'];

    /**
     * Human-readable one-line summary for display in the UI.
     * e.g. "Webmaster Mo Nasri logged in successfully."
     */
    public function getReadableSummaryAttribute(): string
    {
        $actorLabel = $this->getActorLabel();
        $actionPhrase = $this->getActionPhrase();
        $alreadyFailure = $this->actionIsFailure();
        $statusWord = ($this->status === 'failure' && ! $alreadyFailure) ? ' (failed)' : '';

        if ($actorLabel && $actionPhrase) {
            return trim($actorLabel . ' ' . $actionPhrase) . $statusWord . '.';
        }
        if ($actionPhrase) {
            return trim($actionPhrase) . $statusWord . '.';
        }

        $pathLabel = $this->getReadablePathLabel();
        if ($pathLabel && $this->type === 'api_request') {
            $failed = ($this->status === 'failure' && ! $this->actionIsFailure()) ? ' (failed)' : '';
            return 'API request: ' . $pathLabel . $failed . '.';
        }
        if ($pathLabel) {
            return ($this->request_method ? $this->request_method . ' ' : '') . $pathLabel . '.';
        }
        return $this->description ?: 'Activity logged.';
    }

    /** True when action already implies failure (e.g. login.failed) so we don't add " (failed)". */
    private function actionIsFailure(): bool
    {
        return in_array($this->action, ['login.failed', 'password.reset_failed'], true)
            || str_contains((string) $this->action, 'failed');
    }

    private function getActorLabel(): string
    {
        if ($this->actor_name) {
            return $this->getActorTypeLabel().' '.$this->actor_name;
        }
        if ($this->relationLoaded('actor') && $this->actor) {
            $name = trim($this->actor->first_name . ' ' . $this->actor->last_name) ?: $this->actor->email;
            $type = $this->getActorTypeLabel();
            return "{$type} {$name}";
        }
        if ($this->actor_id && $this->user_type) {
            $type = $this->getActorTypeLabel();
            return "{$type} #{$this->actor_id}";
        }
        if ($this->actor_id) {
            return $this->getActorTypeLabel() . ' #' . $this->actor_id;
        }
        if ($this->category === 'auth' && in_array($this->action, ['login.failed', 'register'], true)) {
            return 'Someone';
        }
        return '';
    }

    private function getActorTypeLabel(): string
    {
        return match ($this->user_type) {
            'admin' => 'Admin',
            'designer' => 'Designer',
            'customer' => 'Customer',
            default => 'User',
        };
    }

    /**
     * Human-readable subject for summary: " Name (#14)" or " John Doe (#14)" when subject loaded.
     * Uses loaded subject when available to show name/title instead of only id. Leading space for phrase concatenation.
     */
    private function getSubjectLabel(): string
    {
        if (! $this->subject_id) {
            return '';
        }
        $idSuffix = ' (#' . $this->subject_id . ')';
        if ($this->relationLoaded('subject') && $this->subject) {
            $name = $this->getSubjectDisplayName($this->subject);
            return ' ' . ($name ? $name . $idSuffix : '#' . $this->subject_id);
        }
        return ' #' . $this->subject_id;
    }

    protected function getSubjectDisplayName(object $subject): string
    {
        if (isset($subject->first_name, $subject->last_name)) {
            return trim($subject->first_name . ' ' . $subject->last_name) ?: ($subject->email ?? '');
        }
        if (isset($subject->name)) {
            return (string) $subject->name;
        }
        if (isset($subject->title)) {
            return (string) $subject->title;
        }
        return '';
    }

    /**
     * Minimal subject for API: id + display_name (no full model). Replaces full subject in response.
     */
    public function getSubjectDisplayAttribute(): ?array
    {
        if (! $this->subject_id) {
            return null;
        }
        $name = null;
        if ($this->relationLoaded('subject') && $this->subject) {
            $name = $this->getSubjectDisplayName($this->subject);
        }
        return [
            'id' => $this->subject_id,
            'display_name' => $name ?? '#' . $this->subject_id,
        ];
    }

    private function getActionPhrase(): string
    {
        $subjectPart = $this->getSubjectLabel();

        $phrases = [
            'auth' => [
                'login.success' => 'logged in successfully',
                'login.failed' => 'failed login attempt',
                'login' => 'attempted to sign in',
                'created' => 'attempted to sign in',
                'logout' => 'logged out',
                'register' => 'registered a new account',
                'email.verified' => 'verified their email',
                'email.resend_verification' => 'requested verification email',
                'password.forgot' => 'requested password reset',
                'password.reset' => 'reset their password',
                'password.request_code' => 'requested password change code',
                'password.change' => 'changed their password',
            ],
            'webmaster' => [
                'webmaster.created' => 'created webmaster' . $subjectPart,
                'webmaster.updated' => 'updated webmaster' . $subjectPart,
                'webmaster.deleted' => 'deleted webmaster' . $subjectPart,
                'webmaster.password_changed' => 'changed password for webmaster' . $subjectPart,
            ],
            'user' => [
                'user.created' => 'created user' . $subjectPart,
                'user.updated' => 'updated user' . $subjectPart,
                'user.deleted' => 'deleted user' . $subjectPart,
                'user.password_changed' => 'changed password for user' . $subjectPart,
                'user.avatar_uploaded' => 'uploaded avatar for user' . $subjectPart,
                'user.avatar_deleted' => 'removed avatar for user' . $subjectPart,
            ],
            'counterparty' => [
                'counterparty.created' => 'created counterparty' . $subjectPart,
                'counterparty.updated' => 'updated counterparty' . $subjectPart,
                'counterparty.deleted' => 'deleted counterparty' . $subjectPart,
                'counterparty.logo_uploaded' => 'uploaded logo for counterparty' . $subjectPart,
                'counterparty.logo_deleted' => 'removed logo for counterparty' . $subjectPart,
            ],
            'help_manual' => [
                'help_manual.created' => 'created help manual' . $subjectPart,
                'help_manual.updated' => 'updated help manual' . $subjectPart,
                'help_manual.deleted' => 'deleted help manual' . $subjectPart,
                'help_manual.sort' => 'reordered help manuals',
                'help_manual_category.created' => 'created help manual category' . $subjectPart,
                'help_manual_category.updated' => 'updated help manual category' . $subjectPart,
                'help_manual_category.deleted' => 'deleted help manual category' . $subjectPart,
            ],
            'master_data' => [
                'sector.created' => 'created sector' . $subjectPart,
                'sector.updated' => 'updated sector' . $subjectPart,
                'sector.deleted' => 'deleted sector' . $subjectPart,
                'sector.bulk_created' => 'created sectors in bulk',
                'sector.sort_order_updated' => 'updated sector sort order',
                'master_data.cache_cleared' => 'cleared master data cache',
            ],
            'blog' => [
                'blog.created' => 'created blog post' . $subjectPart,
                'blog.updated' => 'updated blog post' . $subjectPart,
                'blog.deleted' => 'deleted blog post' . $subjectPart,
                'blog.photo_uploaded' => 'uploaded photo for blog post' . $subjectPart,
                'blog.photo_deleted' => 'removed photo for blog post' . $subjectPart,
            ],
            'blog_category' => [
                'blog_category.created' => 'created blog category' . $subjectPart,
                'blog_category.updated' => 'updated blog category' . $subjectPart,
                'blog_category.deleted' => 'deleted blog category' . $subjectPart,
            ],
            'blog_tag' => [
                'blog_tag.created' => 'created blog tag' . $subjectPart,
                'blog_tag.updated' => 'updated blog tag' . $subjectPart,
                'blog_tag.deleted' => 'deleted blog tag' . $subjectPart,
            ],
            'blog_comment' => [
                'blog_comment.approved' => 'approved comment' . $subjectPart,
                'blog_comment.rejected' => 'rejected comment' . $subjectPart,
                'blog_comment.updated' => 'updated comment' . $subjectPart,
                'blog_comment.deleted' => 'deleted comment' . $subjectPart,
            ],
            'contact' => [
                'contact.updated' => 'updated contact submission' . $subjectPart,
                'contact.deleted' => 'deleted contact submission' . $subjectPart,
            ],
            'website_admin' => [
                'website_admin.created' => 'created website admin' . $subjectPart,
                'website_admin.updated' => 'updated website admin' . $subjectPart,
                'website_admin.deleted' => 'deleted website admin' . $subjectPart,
            ],
        ];

        // Add other master_data entity actions (region, country, role, etc.)
        $mdEntities = [
            'region', 'country', 'role', 'sub_sector', 'financing_reason', 'facility_category', 'facility_type',
            'facility_ranking', 'deal_size', 'transaction_size', 'currency', 'unit',
            'institution_type', 'doc_type', 'question_category',
        ];
        foreach ($mdEntities as $entity) {
            $phrases['master_data']["{$entity}.created"] = 'created ' . str_replace('_', ' ', $entity) . $subjectPart;
            $phrases['master_data']["{$entity}.updated"] = 'updated ' . str_replace('_', ' ', $entity) . $subjectPart;
            $phrases['master_data']["{$entity}.deleted"] = 'deleted ' . str_replace('_', ' ', $entity) . $subjectPart;
            $phrases['master_data']["{$entity}.bulk_created"] = 'created ' . str_replace('_', ' ', $entity) . 's in bulk';
            $phrases['master_data']["{$entity}.sort_order_updated"] = 'updated ' . str_replace('_', ' ', $entity) . ' sort order';
        }

        $categoryPhrases = $phrases[$this->category] ?? [];
        if (isset($categoryPhrases[$this->action])) {
            return $categoryPhrases[$this->action];
        }

        // Fallback: turn action into readable (e.g. user.updated -> updated user)
        if ($this->action && str_contains($this->action, '.')) {
            [$entity, $verb] = explode('.', $this->action, 2);
            $verb = str_replace('_', ' ', $verb);
            $entity = str_replace('_', ' ', $entity);
            return "{$verb} {$entity}" . $subjectPart;
        }

        return $this->description ?: '';
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(\Modules\Users\Models\User::class, 'actor_id');
    }

    /**
     * Polymorphic relation: the entity this log entry is about (user, counterparty, etc.).
     * Eager-load with 'subject' to get names in readable_summary.
     */
    public function subject(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * Human-readable path for UI, e.g. "Sign in", "User #14", "Counterparties".
     */
    public function getReadablePathAttribute(): ?string
    {
        return $this->getReadablePathLabel();
    }

    private function getReadablePathLabel(): ?string
    {
        $path = $this->request_path ? preg_replace('#^/api/[^/]+/v1#', '', $this->request_path) : '';
        $path = trim($path, '/');
        if (! $path) {
            return null;
        }
        $segments = explode('/', $path);
        $map = [
            'auth/login' => 'Sign in',
            'auth/logout' => 'Sign out',
            'auth/register' => 'Register',
            'auth/me' => 'My profile',
            'webmaster/webmasters' => 'Webmasters',
            'webmaster/users' => 'User',
            'webmaster/counterparties' => 'Counterparty',
            'webmaster/help-manual-categories' => 'Help manual category',
            'webmaster/help-manuals' => 'Help manual',
            'webmaster/master-data' => 'Master data',
            'webmaster/logs' => 'Logs',
            'website/admins' => 'Website admins',
            'website/blog' => 'Blog',
            'website/contacts' => 'Contacts',
        ];
        $key = implode('/', array_slice($segments, 0, 2));
        if (isset($map[$key])) {
            $last = $segments[count($segments) - 1] ?? '';
            if (is_numeric($last)) {
                return $map[$key] . ' #' . $last;
            }
            return $map[$key];
        }
        if (preg_match('#^webmaster/([^/]+)/(\d+)#', $path, $m)) {
            $resource = str_replace('-', ' ', $m[1]);
            return ucfirst($resource) . ' #' . $m[2];
        }
        if (preg_match('#^website/([^/]+)#', $path, $m)) {
            $resource = str_replace('-', ' ', $m[1]);
            $last = $segments[count($segments) - 1] ?? '';
            return is_numeric($last) ? ucfirst($resource) . ' #' . $last : ucfirst($resource);
        }
        return str_replace('-', ' ', $path) ?: null;
    }

    /**
     * Set ID→name resolution maps for readable_changes (used by LogRepo after batch loading).
     *
     * @param  array<string, array<int, string>>  $maps
     */
    public function setResolutionMaps(array $maps): void
    {
        $this->resolutionMaps = $maps;
    }

    /**
     * Human-readable change list for UI: field labels and "X → Y" summaries.
     * Resolves FK IDs to names when resolution maps are set (e.g. User level: 1 → 5 becomes "Basic" → "Advanced").
     */
    public function getReadableChangesAttribute(): array
    {
        $changes = $this->meta['changes'] ?? [];
        if (! is_array($changes)) {
            return [];
        }
        $out = [];
        foreach ($changes as $c) {
            $field = $c['field'] ?? '';
            $from = $c['from'] ?? null;
            $to = $c['to'] ?? null;
            $label = $this->getFieldLabel($field);
            $fromStr = $this->valueToDisplay($from, $field);
            $toStr = $this->valueToDisplay($to, $field);
            $out[] = [
                'field' => $field,
                'field_label' => $label,
                'from' => $from,
                'to' => $to,
                'summary' => $label . ': ' . $fromStr . ' → ' . $toStr,
            ];
        }
        return $out;
    }

    private function getFieldLabel(string $key): string
    {
        $labels = [
            'first_name' => 'First name',
            'last_name' => 'Last name',
            'email' => 'Email',
            'phone' => 'Phone',
            'name' => 'Name',
            'title' => 'Title',
            'slug' => 'Slug',
            'description' => 'Description',
            'body' => 'Content',
            'is_active' => 'Active',
            'role_ids' => 'Roles',
            'transaction_size_ids' => 'Transaction sizes',
            'notes' => 'Notes',
            'position' => 'Position',
            'type' => 'Type',
            'user_type' => 'User type',
            'user_level_id' => 'User level',
            'region_id' => 'Region',
            'country_id' => 'Country',
            'category_id' => 'Category',
            'institution_type_id' => 'Institution type',
            'facility_type_id' => 'Facility type',
            'counterparty_level_id' => 'Counterparty level',
            'sort_order' => 'Sort order',
        ];
        return $labels[$key] ?? str_replace('_', ' ', ucfirst($key));
    }

    /**
     * @param  mixed  $value  Raw value from meta.changes (from/to)
     * @param  string|null  $field  Field name; when set and resolvable, IDs are converted to names via resolution maps
     */
    private function valueToDisplay(mixed $value, ?string $field = null): string
    {
        if ($value === null || $value === '') {
            return '—';
        }
        if ($field && LogResolutionService::isResolvableField($field) && isset($this->resolutionMaps[$field])) {
            $map = $this->resolutionMaps[$field];
            if (is_array($value)) {
                $names = [];
                foreach ($value as $id) {
                    $id = is_numeric($id) ? (int) $id : $id;
                    $names[] = $map[$id] ?? '#' . $id;
                }
                return implode(', ', $names) ?: '—';
            }
            $id = is_numeric($value) ? (int) $value : null;
            if ($id !== null) {
                return $map[$id] ?? (string) $value;
            }
        }
        if (is_bool($value)) {
            return $value ? 'Yes' : 'No';
        }
        if (is_array($value)) {
            return json_encode($value);
        }
        $s = (string) $value;
        return strlen($s) > 100 ? substr($s, 0, 97) . '…' : $s;
    }
}
