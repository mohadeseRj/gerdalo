<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Events\DesignerProductReviewChanged;
use Modules\Catalog\Models\Product;
use Modules\Log\Models\LogEntry;
use Modules\Users\Models\User;

final class ProductReview
{
    public const DRAFT = 'draft';
    public const PENDING = 'pending_review';
    public const APPROVED = 'approved';
    public const REJECTED = 'rejected';
    public const STATES = [self::DRAFT, self::PENDING, self::APPROVED, self::REJECTED];

    private const TRANSITIONS = [
        'submit' => [[self::DRAFT, self::REJECTED], self::PENDING, 'designer'],
        'edit_rejected' => [[self::REJECTED], self::DRAFT, 'designer'],
        'edit_approved' => [[self::APPROVED], self::PENDING, 'designer'],
        'approve' => [[self::PENDING], self::APPROVED, 'admin'],
        'reject' => [[self::PENDING], self::REJECTED, 'admin'],
        'reopen' => [[self::APPROVED], self::PENDING, 'admin'],
    ];

    // The caller holds the product lock and persists this change in the same transaction.
    public function transition(Product $product, User $actor, string $action, ?string $reason = null): void
    {
        [$from, $to, $type] = self::TRANSITIONS[$action];
        abort_unless($actor->type === $type && ($type !== 'designer' || $actor->id === $product->designer_id), 403);
        $before = $product->review_status;
        abort_unless(in_array($before, $from, true), 409);

        $product->review_status = $to;
        if ($to !== self::DRAFT) {
            $product->review_reason = $reason;
        }
        if ($to === self::PENDING) {
            $product->review_submitted_at = now();
        }
        $product->reviewed_at = in_array($to, [self::APPROVED, self::REJECTED], true) ? now() : null;

        LogEntry::create([
            'type' => 'audit', 'category' => 'catalog', 'action' => 'designer_product.'.$action,
            'actor_id' => $actor->id, 'actor_type' => 'user', 'user_type' => $actor->type,
            'subject_type' => 'product', 'subject_id' => $product->id, 'status' => 'success',
            'meta' => ['before' => $before, 'after' => $to, 'reason' => $reason, 'design_version_id' => $product->design_version_id],
        ]);
        if ($to !== self::DRAFT) {
            $event = new DesignerProductReviewChanged($product->id, $actor->id, $before, $to, $reason);
            DB::afterCommit(fn () => event($event));
        }
    }
}
