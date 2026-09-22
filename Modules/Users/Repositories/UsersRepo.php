<?php

namespace Modules\Users\Repositories;

use Modules\Users\Models\User;
use Modules\Users\Models\UserLevel;
use Illuminate\Database\Eloquent\Collection;

class UsersRepo
{
    /**
     * Get all users with their relationships
     */
    public function getAll(): Collection
    {
        return User::with([
            'userLevel',
            'region',
            'country', 
            'sectors',
            'avatar'
        ])->get();
    }

    /**
     * Find user by ID with relationships
     */
    public function findById(int $id): ?User
    {
        return User::with([
            'userLevel',
            'region',
            'country',
            'sectors', 
            'avatar'
        ])->find($id);
    }

    /**
     * Create new user
     */
    public function create(array $data): User
    {
        $type = $data['type'] ?? 'customer';
        if ($type !== 'webmaster') {
            if (! isset($data['user_level_id'])) {
                $data['user_level_id'] = $type === User::TYPE_WEBSITE_EDITOR ? null : 0;
            }
            if (! isset($data['user_type'])) {
                $data['user_type'] = $type === User::TYPE_WEBSITE_EDITOR ? User::USER_TYPE_WEBSITE_EDITOR : 'Basic User';
            }
        }

        $user = User::create($data);
        
        return $this->findById($user->id);
    }

    /**
     * Update user
     */
    public function update(int $id, array $data): ?User
    {
        $user = User::find($id);
        
        if (!$user) {
            return null;
        }

        $user->update($data);
        
        return $this->findById($id);
    }

    /**
     * Delete user
     */
    public function delete(int $id): bool
    {
        $user = User::find($id);
        
        if (!$user) {
            return false;
        }

        return $user->delete();
    }

    /**
     * Get all user levels
     */
    public function getUserLevels(): Collection
    {
        return UserLevel::orderBy('id')->get();
    }

    /**
     * Get users by type (excluding webmasters)
     */
    public function getUsersByType(string $userType): Collection
    {
        return User::dashboardUsers()
            ->with([
                'userLevel',
                'region',
                'country',
                'sectors',
                'avatar'
            ])
            ->where('user_type', $userType)
            ->get();
    }

    /**
     * Get users by level (excluding webmasters)
     */
    public function getUsersByLevel(int $levelId): Collection
    {
        return User::dashboardUsers()
            ->with([
                'userLevel',
                'region',
                'country',
                'sectors',
                'avatar'
            ])
            ->where('user_level_id', $levelId)
            ->get();
    }

    /**
     * Get users by location (region/country).
     * region_id and country_id match users.region_id and users.country_id.
     */
    public function getUsersByLocation(?int $regionId = null, ?int $countryId = null): Collection
    {
        $query = User::dashboardUsers()->with([
            'userLevel',
            'region',
            'country',
            'sectors',
            'avatar'
        ]);

        if ($regionId) {
            $query->where('region_id', $regionId);
        }

        if ($countryId) {
            $query->where('country_id', $countryId);
        }

        return $query->get();
    }

    /**
     * Get users by sector(s). Pass a single id or array of sector ids.
     */
    public function getUsersBySector(int|array $sectorIds): Collection
    {
        $ids = is_array($sectorIds) ? $sectorIds : [$sectorIds];
        return User::dashboardUsers()
            ->with([
                'userLevel',
                'region',
                'country',
                'sectors',
                'avatar'
            ])
            ->whereHas('sectors', fn ($q) => $q->whereIn('sectors.id', $ids))
            ->get();
    }
}