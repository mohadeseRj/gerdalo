<?php

namespace Modules\Website\Contact\Repositories;

use Illuminate\Support\Facades\DB;
use Modules\Users\Services\DesignerSlugs;
use App\Traits\ApiResponse;
use App\Traits\PaginationResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Modules\Log\Services\LogService;
use Modules\Website\Contact\Models\Contact;

class ContactRepo
{
    use ApiResponse, PaginationResponse;

    public function __construct(
        protected LogService $logService
    ) {}

    /** Max submissions per IP per minute */
    private const RATE_LIMIT_IP_ATTEMPTS = 3;

    private const RATE_LIMIT_IP_DECAY = 60;

    /** Max submissions per email per hour */
    private const RATE_LIMIT_EMAIL_ATTEMPTS = 5;

    private const RATE_LIMIT_EMAIL_DECAY = 3600;

    /** Max body length to reduce spam payloads */
    private const MAX_BODY_LENGTH = 10000;

    public function submit(Request $request): JsonResponse
    {
        $ip = $request->ip() ?? '0.0.0.0';
        $email = trim((string) $request->input('email', ''));
        $phone = trim((string) $request->input('phone_number', ''));
        $contactIdentity = $email !== '' ? strtolower($email) : ('phone:' . preg_replace('/\D+/', '', $phone));

        $ipKey = 'contact:ip:' . $ip;
        $contactKey = 'contact:identity:' . $contactIdentity;

        if (RateLimiter::tooManyAttempts($ipKey, self::RATE_LIMIT_IP_ATTEMPTS)) {
            return $this->errorResponse(
                'TOO_MANY_REQUESTS',
                'Too many contact requests from this IP. Please try again later.',
                429
            );
        }

        if (RateLimiter::tooManyAttempts($contactKey, self::RATE_LIMIT_EMAIL_ATTEMPTS)) {
            return $this->errorResponse(
                'TOO_MANY_REQUESTS',
                'Too many contact requests for this contact. Please try again later.',
                429
            );
        }

        try {
            $contact = Contact::create([
                'user_id' => $request->user('api')?->id,
                'name' => $request->input('name'),
                'email' => $email !== '' ? $email : null,
                'company_name' => $request->input('company_name'),
                'phone_number' => $phone !== '' ? $phone : null,
                'body' => $request->input('body'),
                'order_number' => $request->input('order_number'),
                'designer_name' => self::designerName($request->input('designer')),
                'ip_address' => $ip,
            ]);

            rescue(fn () => \Modules\Users\Notifications\NoticePublisher::admins('admin_message')); 
            RateLimiter::hit($ipKey, self::RATE_LIMIT_IP_DECAY);
            RateLimiter::hit($contactKey, self::RATE_LIMIT_EMAIL_DECAY);

            return $this->successResponse(
                ['id' => $contact->id],
                'CONTACT_SUBMITTED',
                'Thank you for your message. We will get back to you soon.',
                201
            );
        } catch (\Exception $e) {
            Log::error('Contact submit failed: ' . $e->getMessage(), ['ip' => $ip]);

            return $this->errorResponse('SUBMIT_FAILED', 'Unable to submit your message. Please try again later.', 500);
        }
    }

    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = $this->getPerPage($request->get('per_page'));
            $search = $request->get('search');
            $status = $request->get('status'); // unread, read, replied

            $query = Contact::query()->orderByDesc('created_at');

            if ($search && is_string($search)) {
                $term = '%' . trim($search) . '%';
                $query->where(function ($q) use ($term) {
                    $q->where('name', 'like', $term)
                        ->orWhere('email', 'like', $term)
                        ->orWhere('company_name', 'like', $term)
                        ->orWhere('phone_number', 'like', $term)
                        ->orWhere('body', 'like', $term);
                });
            }

            if ($status === 'unread') {
                $query->unread();
            } elseif ($status === 'read') {
                $query->read();
            } elseif ($status === 'replied') {
                $query->replied();
            }

            $paginator = $query->paginate($perPage);
            $paginator->getCollection()->transform(fn (Contact $c) => $this->formatContactForApi($c));

            return $this->paginatedResponse($paginator, 'SUCCESS', 'Contacts retrieved successfully.');
        } catch (\Exception $e) {
            Log::error('Contact index failed: ' . $e->getMessage());

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve contacts.', 500);
        }
    }

    public function show(int $id): JsonResponse
    {
        try {
            $contact = Contact::find($id);
            if (! $contact) {
                return $this->errorResponse('NOT_FOUND', 'Contact not found.', 404);
            }

            return $this->successResponse(
                $this->formatContactForApi($contact),
                'SUCCESS',
                'Contact retrieved successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Contact show failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('RETRIEVAL_FAILED', 'Failed to retrieve contact.', 500);
        }
    }

    public function update(Request $request, int $id): JsonResponse
    {
        try {
            $contact = Contact::find($id);
            if (! $contact) {
                return $this->errorResponse('NOT_FOUND', 'Contact not found.', 404);
            }

            $data = $request->only(['topic', 'reply_channel']);
            if ($request->has('read_at')) {
                $data['read_at'] = $request->boolean('read_at') ? now() : null;
            }
            if ($request->has('replied_at')) {
                $data['replied_at'] = $request->boolean('replied_at') ? now() : null;
            }
            if ($request->has('admin_notes')) {
                $data['admin_notes'] = $request->input('admin_notes');
            }

            if ($request->boolean('replied_at')) {
                $data['read_at'] = $contact->read_at ?? now();
            }
            $contact->update($data);

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'contact',
                'action' => 'contact.updated',
                'description' => 'Contact submission updated',
                'subject_type' => 'contact',
                'subject_id' => $contact->id,
                'request_method' => 'PUT',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(
                $this->formatContactForApi($contact->fresh()),
                'CONTACT_UPDATED',
                'Contact updated successfully.'
            );
        } catch (\Exception $e) {
            Log::error('Contact update failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('UPDATE_FAILED', 'Failed to update contact.', 500);
        }
    }

    public function destroy(int $id): JsonResponse
    {
        try {
            $contact = Contact::find($id);
            if (! $contact) {
                return $this->errorResponse('NOT_FOUND', 'Contact not found.', 404);
            }

            $contact->delete();

            $this->logService->log([
                'type' => 'entity_change',
                'category' => 'contact',
                'action' => 'contact.deleted',
                'description' => 'Contact submission deleted',
                'subject_type' => 'contact',
                'subject_id' => (int) $id,
                'request_method' => 'DELETE',
                'request_path' => request()?->path() ? '/' . ltrim(request()->path(), '/') : null,
                'ip' => request()?->ip(),
                'user_agent' => request()?->userAgent(),
                'status' => 'success',
                'http_status' => 200,
            ]);

            return $this->successResponse(null, 'CONTACT_DELETED', 'Contact deleted successfully.', 200);
        } catch (\Exception $e) {
            Log::error('Contact destroy failed: ' . $e->getMessage(), ['id' => $id]);

            return $this->errorResponse('DELETE_FAILED', 'Failed to delete contact.', 500);
        }
    }

    public static function getMaxBodyLength(): int
    {
        return self::MAX_BODY_LENGTH;
    }

    /** The artist name behind a reported page address (D-17). */
    private static function designerName(?string $slug): ?string
    {
        $id = blank($slug) ? null : DesignerSlugs::owner($slug);

        return $id === null ? null : DB::table('content_translations')->where('designer_id', $id)
            ->orderByRaw("CASE WHEN locale = 'fa' THEN 0 ELSE 1 END")->value('name');
    }

    private function formatContactForApi(Contact $contact): array
    {
        return [
            'id' => $contact->id,
            'name' => $contact->name,
            'email' => $contact->email,
            'company_name' => $contact->company_name,
            'phone_number' => $contact->phone_number,
            'body' => $contact->body,
            'order_number' => $contact->order_number,
            'topic' => $contact->topic,
            'reply_channel' => $contact->reply_channel,
            'designer_name' => $contact->designer_name,
            'ip_address' => $contact->ip_address,
            'read_at' => $contact->read_at?->toIso8601String(),
            'replied_at' => $contact->replied_at?->toIso8601String(),
            'admin_notes' => $contact->admin_notes,
            'created_at' => $contact->created_at->toIso8601String(),
            'updated_at' => $contact->updated_at->toIso8601String(),
        ];
    }
}
