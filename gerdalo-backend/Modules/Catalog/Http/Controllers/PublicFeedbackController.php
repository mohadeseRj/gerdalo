<?php

namespace Modules\Catalog\Http\Controllers;

use App\Services\ContentLocale;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Catalog\Services\Feedback\BuyerReviews;
use Modules\Catalog\Services\Feedback\ProductQuestions;
use Modules\Catalog\Services\Feedback\Subjects;

/** Published reviews and questions of one product page. */
final class PublicFeedbackController
{
    public function reviews(Request $request, BuyerReviews $reviews, string $type, int $id)
    {
        $data = $request->validate([
            'sort' => ['sometimes', Rule::in(['newest', 'highest', 'lowest'])],
            'photos' => 'sometimes|boolean', 'limit' => 'sometimes|integer|between:1,200',
        ]);
        abort_unless(Subjects::isPublic($type, $id), 404);
        $locale = ContentLocale::fromRequest($request)->locale;

        return response()->json([
            'summary' => $reviews->summary($type, $id, $locale),
        ] + $reviews->list($type, $id, $locale, $data['sort'] ?? 'newest', $request->boolean('photos'), (int) ($data['limit'] ?? 5)))
            ->header('Cache-Control', 'no-store');
    }

    public function questions(Request $request, ProductQuestions $questions, string $type, int $id)
    {
        $data = $request->validate(['limit' => 'sometimes|integer|between:1,200', 'focus' => 'sometimes|integer|min:1']);
        abort_unless(Subjects::isPublic($type, $id), 404);

        return response()->json($questions->list($type, $id, (int) ($data['limit'] ?? 3), isset($data['focus']) ? (int) $data['focus'] : null))
            ->header('Cache-Control', 'no-store');
    }

    /** A picture is public only while it is part of the published version. */
    public function image(int $review, string $image)
    {
        $row = DB::table('catalog_reviews')->where('id', $review)->whereNotNull('published')->first(['published']);
        abort_unless($row && in_array($image, json_decode($row->published, true)['images'], true)
            && BuyerReviews::disk()->exists(BuyerReviews::path($review, $image)), 404);

        return response(BuyerReviews::disk()->get(BuyerReviews::path($review, $image)), 200, [
            'Content-Type' => 'image/webp', 'Cache-Control' => 'public, max-age=300', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
