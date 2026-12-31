<?php

namespace Modules\Users\Models;

use App\Models\ContentTranslation;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Auth\MustVerifyEmail as MustVerifyEmailTrait;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Traits\HasRoles;
use Tymon\JWTAuth\Contracts\JWTSubject;


class User extends Authenticatable implements MustVerifyEmail, JWTSubject
{
    use SoftDeletes, Notifiable, MustVerifyEmailTrait, HasRoles;

    protected string $guard_name = 'api';

    /** Marketplace buyer. */
    public const TYPE_CUSTOMER = 'customer';

    /** Marketplace designer (studio panel). */
    public const TYPE_DESIGNER = 'designer';

    /** Platform admin (CMS /grdl-pnl). */
    public const TYPE_ADMIN = 'admin';

    /** user_type enum: classification label. */
    public const USER_TYPE_BASIC = 'Basic User';

    /** user_type enum: classification label. */
    public const USER_TYPE_INFO = 'Info User';

    /** user_type enum: platform admin. */
    public const USER_TYPE_ADMIN = 'Admin';

    protected $fillable = [
        'identifier',
        'first_name',
        'last_name',
        'email',
        'phone',
        'password',
        'notes',
        'about',
        'position',
        'user_level_id',
        'user_type',
        'region_id',
        'country_id',
        'type',
        'is_active',
        'role_ids',
        'failed_login_attempts',
        'last_failed_login_at',
        'last_login_at',
        'failed_login_notified',
        'avatar_id',
        'requested_counterparty_name',
        'requested_counterparty_id',
        'email_visible',
        'phone_visible',
        'counterparty_visible',
        'region_country_visible',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'national_id',
        'national_id_key',
        'session_version',
        'birth_date',
        'gender',
        'contact_email',
        'artist_key',
        'artist_links',
        'designer_application',
    ];


    protected $casts = [
        'email_verified_at'        => 'datetime',
        'deleted_at'               => 'datetime',
        'is_active'                => 'boolean',
        'designer_profile_version' => 'integer',
        'designer_application'     => 'array',
        'artist_links'             => 'array',
        'artist_specialties'       => 'array',
        'guide_consent'            => 'boolean',
        'national_id'               => 'encrypted',
        'birth_date'                => 'date:Y-m-d',
        'role_ids'                 => 'array',
        'failed_login_attempts'    => 'integer',
        'last_failed_login_at'     => 'datetime',
        'last_login_at'            => 'datetime',
        'failed_login_notified'    => 'boolean',
        'user_level_id'            => 'integer',
        'region_id'               => 'integer',
        'country_id'              => 'integer',
        'email_visible'            => 'boolean',
        'phone_visible'            => 'boolean',
        'counterparty_visible'     => 'boolean',
        'region_country_visible'     => 'boolean',
    ];

    protected $attributes = [
        'user_level_id' => 1, // level with name "0"
        'user_type' => 'Basic User',
    ];

    /**
     * Scope: marketplace customers only.
     */
    public function designerApplicationSummary(): ?array
    {
        if ($this->designer_application === null) return null;

        return array_diff_key($this->designer_application, array_flip(['portfolio', 'links', 'shop', 'samples']));
    }

    public function scopeCustomers(Builder $query): Builder
    {
        return $query->where('type', self::TYPE_CUSTOMER);
    }

    /**
     * Scope: marketplace designers only.
     */
    public function scopeDesigners(Builder $query): Builder
    {
        return $query->marketplace()->whereNotNull('designer_status');
    }

    public function scopeMarketplace(Builder $query): Builder
    {
        return $query->whereIn('type', [self::TYPE_CUSTOMER, self::TYPE_DESIGNER]);
    }

    /**
     * Scope: platform admins (CMS).
     */
    public function scopeAdmins(Builder $query): Builder
    {
        return $query->where('type', self::TYPE_ADMIN);
    }

    public function isCustomer(): bool
    {
        return $this->type === self::TYPE_CUSTOMER;
    }

    public function isDesigner(): bool
    {
        return $this->type === self::TYPE_DESIGNER
            || ($this->isCustomer() && $this->designer_status !== null);
    }

    public function translations()
    {
        return $this->hasMany(ContentTranslation::class, 'designer_id');
    }

    public function marketplaceAddresses(): HasMany
    {
        return $this->hasMany(MarketplaceAddress::class);
    }

    public function isAdmin(): bool
    {
        return $this->type === self::TYPE_ADMIN;
    }

    /**
     * User level IDs that grant directory access. Auto-calculated; not stored in DB.
     * Edit this array to change which levels can access the Directory (default: all 11 levels).
     */
    public static array $directoryAccessUserLevelIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

    /**
     * Whether the user can access the Directory. Derived from user_level_id (not stored).
     */
    public function getCanAccessDirectoryAttribute(): bool
    {
        $levelId = $this->attributes['user_level_id'] ?? null;
        if ($levelId === null) {
            return false;
        }

        return in_array((int) $levelId, self::$directoryAccessUserLevelIds, true);
    }

    protected static function booted(): void
    {
        static::creating(function (User $user) {
            if (empty($user->identifier)) {
                self::assignNextIdentifier($user);
            }

            if (
                in_array($user->type, [self::TYPE_CUSTOMER, self::TYPE_DESIGNER], true)
                && ! array_key_exists('is_active', $user->getAttributes())
            ) {
                $user->is_active = true;
            }
        });
    }

    /**
     * Ensure identifier is set before insert (runs even when model events are disabled, e.g. seeding).
     */
    protected function performInsert(Builder $query): bool
    {
        if (empty($this->identifier)) {
            self::assignNextIdentifier($this);
        }

        return parent::performInsert($query);
    }

    private static function assignNextIdentifier(User $user): void
    {
        DB::transaction(function () use ($user) {
            $last = self::orderBy('id', 'desc')->lockForUpdate()->first();
            $user->setAttribute('identifier', self::nextIdentifier($last?->identifier));
        });
    }

    /**
     * Next identifier after current. Format: letter A–Z + 5 digits (00001–99999).
     * A00001..A99999, then B00001..B99999, … up to Z99999.
     */
    public static function nextIdentifier(?string $current): string
    {
        if (! $current || strlen($current) < 6) {
            return 'A00001';
        }
        $letter = $current[0];
        $num = (int) substr($current, 1, 5);
        if ($num < 99999) {
            return $letter . str_pad((string) ($num + 1), 5, '0', STR_PAD_LEFT);
        }
        if ($letter === 'Z') {
            throw new \RuntimeException('Maximum user identifier (Z99999) reached.');
        }

        return chr(ord($letter) + 1) . '00001';
    }

    // JWT
    public function getJWTIdentifier()
    {
        return $this->getKey();
    }

    public function getJWTCustomClaims()
    {
        // Keep claims small: auth_token is stored in a cookie (browser ~4KB limit).
        // Full permissions stay on /auth/login and /auth/me responses only.
        $roles = [];
        try {
            $roles = $this->getRoleNames()->values()->all();
        } catch (\Throwable) {
            // Spatie tables may be missing before migrate/seed
        }

        return [
            'type' => $this->type,
            'roles' => $roles,
            'session_version' => (int) $this->session_version,
        ];
    }

    /**
     * Send the password reset notification.
     */
    public function sendPasswordResetNotification(mixed $token): void
    {
        $this->notify(new \Modules\Auth\Notifications\ResetPasswordNotification($token));
    }

    /**
     * Get the user's avatar (Media relation).
     */
    public function avatar()
    {
        return $this->belongsTo(\Modules\Media\Models\Media::class, 'avatar_id');
    }

    /**
     * Standard avatar object for API responses. Returns null when user has no avatar.
     * Use everywhere (users list, single user, auth, etc.).
     *
     * @return array{id: int, url: string|null, width: int|null, height: int|null, size_kb: float}|null
     */
    public function getAvatarForApi(): ?array
    {
        if (! $this->avatar_id) {
            return null;
        }
        if (! $this->relationLoaded('avatar')) {
            $this->load('avatar');
        }
        $media = $this->avatar;
        return $media ? $media->toAvatarArray() : null;
    }

    /**
     * Send the email verification notification.
     */
    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new \Modules\Auth\Notifications\VerifyEmailNotification);
    }

    /**
     * Get the user's level
     */
    public function userLevel()
    {
        return $this->belongsTo(UserLevel::class, 'user_level_id');
    }
}
