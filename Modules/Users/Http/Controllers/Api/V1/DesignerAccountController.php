<?php

namespace Modules\Users\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Modules\Auth\Http\Requests\Api\V1\DesignerLoginRequest;
use Modules\Auth\Repositories\AuthRepo;
use Modules\Users\Http\Requests\Api\V1\AcceptDesignerTermsRequest;
use Modules\Users\Http\Requests\Api\V1\RegisterDesignerRequest;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;
use Modules\Users\Support\DesignerTerms;

final class DesignerAccountController extends Controller
{
    public function register(RegisterDesignerRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['password'] = Hash::make($data['password']);
        try {
            $user = DB::transaction(function () use ($data) {
                $user = new User($data + [
                    'type' => User::TYPE_DESIGNER,
                    'user_type' => User::USER_TYPE_INFO,
                    'is_active' => false,
                    'email_visible' => false,
                    'phone_visible' => false,
                ]);
                $user->designer_status = DesignerAccess::PENDING;
                $user->save();
                $user->assignRole(User::TYPE_DESIGNER);

                return $user;
            });
        } catch (UniqueConstraintViolationException $exception) {
            if (! DB::table('users')->where('email', $data['email'])->exists()) {
                throw $exception;
            }
            throw ValidationException::withMessages(['email' => __('validation.unique', ['attribute' => 'email'])]);
        }
        $user->sendEmailVerificationNotification();

        return $this->panelData(['status' => DesignerAccess::PENDING], 201);
    }

    public function login(DesignerLoginRequest $request, AuthRepo $auth): JsonResponse
    {
        return $auth->designerLogin($request);
    }

    public function terms(Request $request, DesignerTerms $terms): JsonResponse
    {
        $current = $terms->current();

        return $this->panelData([
            'current' => $current,
            'accepted' => $current && $terms->accepted($request->user(), $current->version),
            'latest_acceptance' => $terms->latestAcceptance($request->user()),
        ]);
    }

    public function acceptTerms(AcceptDesignerTermsRequest $request, DesignerTerms $terms): JsonResponse
    {
        $data = $request->validated();
        $terms->accept($request->user(), (int) $data['version']);

        return $this->terms($request, $terms);
    }
}
