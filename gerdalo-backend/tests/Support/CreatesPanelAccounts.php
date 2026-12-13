<?php

namespace Tests\Support;

use Illuminate\Support\Facades\DB;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

trait CreatesPanelAccounts
{
    private function panelAccount(
        array $attributes = [],
        ?string $status = DesignerAccess::APPROVED,
        bool $acceptedTerms = false,
    ): User {
        $user = new User($attributes + [
            'first_name' => 'Fixture',
            'last_name' => 'Account',
            'email' => uniqid().'@example.test',
            'type' => User::TYPE_DESIGNER,
            'is_active' => true,
            'password' => bcrypt('Fixture-123'),
        ]);
        $user->forceFill(['designer_status' => $status, 'email_verified_at' => now()])->save();
        if ($user->isDesigner()) {
            $user->assignRole(User::TYPE_DESIGNER);
            if ($acceptedTerms) {
                DB::table('designer_terms_acceptances')->insert([
                    'designer_id' => $user->id, 'version' => 1, 'accepted_at' => now(),
                ]);
            }
        }

        return $user;
    }
}
