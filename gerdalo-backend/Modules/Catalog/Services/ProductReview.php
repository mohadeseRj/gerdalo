<?php

namespace Modules\Catalog\Services;

use Illuminate\Support\Facades\DB;
use Modules\Catalog\Events\DesignerProductReviewChanged;
use Modules\Catalog\Models\Product;
use Modules\Log\Services\LogService;
use Modules\Users\Models\User;
use Modules\Users\Support\DesignerAccess;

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
        $allowed = $type === 'designer'
            ? $actor->id === $product->designer_id && DesignerAccess::allowsPanel($actor)
            : $actor->isAdmin();
        abort_unless($allowed, 403);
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

        LogService::audit($actor, 'catalog', 'designer_product.'.$action, [
            'before' => $before, 'after' => $to, 'reason' => $reason, 'design_version_id' => $product->design_version_id,
        ], 'product', $product->id);
        if ($to !== self::DRAFT) {
            $event = new DesignerProductReviewChanged($product->id, $actor->id, $before, $to, $reason);
            DB::afterCommit(fn () => event($event));
        }
    }
}
