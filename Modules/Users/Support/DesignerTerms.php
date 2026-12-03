<?php

namespace Modules\Users\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Users\Models\User;
use Modules\Users\Policies\DesignerPanelPolicy;

final class DesignerTerms
{
    public function current(): ?object
    {
        return DB::table('designer_terms_versions')->where('effective_at', '<=', now())
            ->orderByDesc('effective_at')->orderByDesc('version')->first();
    }

    public function latestAcceptance(User $user): ?object
    {
        return $this->acceptances($user)->orderByDesc('accepted_at')->orderByDesc('version')->first();
    }

    public function accepted(User $user, int $version): bool
    {
        return $this->acceptances($user)->where('version', $version)->exists();
    }

    public function ensureCanSubmit(User $user): void
    {
        abort_unless(DesignerAccess::allowsPanel($user) && $this->hasAcceptedCurrent($user), 403, 'Current designer terms must be accepted.');
    }

    public function hasAcceptedCurrent(User $user): bool
    {
        $current = $this->current();

        return $current && $this->accepted($user, $current->version);
    }

    public function accept(User $user, int $version): void
    {
        DB::transaction(function () use ($user, $version) {
            $user = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_unless(DesignerPanelPolicy::acceptTerms($user), 403);
            $current = $this->current();
            if (! $current || (int) $current->version !== $version) {
                throw ValidationException::withMessages(['version' => 'The current terms version has changed.']);
            }
            if (! $this->accepted($user, $version)) {
                DB::table('designer_terms_acceptances')->insert([
                    'designer_id' => $user->id, 'version' => $version, 'accepted_at' => now(),
                ]);
            }
        });
    }

    private function acceptances(User $user)
    {
        return DB::table('designer_terms_acceptances')->where('designer_id', $user->id);
    }
}
