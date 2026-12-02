<?php

namespace Modules\Catalog\Events;

final class DesignerProductReviewChanged
{
    public function __construct(
        public readonly int $productId,
        public readonly int $actorId,
        public readonly string $before,
        public readonly string $after,
        public readonly ?string $reason,
    ) {}
}
