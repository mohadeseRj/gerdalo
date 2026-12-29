<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Catalog\Models\Category;
use Modules\Catalog\Models\ProductModel;
use Modules\Catalog\Services\Feedback\Subjects;
use Modules\Catalog\Services\SalesRanking;
use Modules\Users\Models\Order;
use Modules\Users\Models\User;
use Tests\PublishesCatalogFixtures;

/** Step 28: reviews, questions and what sold (F-097, F-112, F-117, F-145 to F-147, F-153, F-169, F-305, F-321 to F-323). */
final class FeedbackAndSalesTest extends StudioWorkFixture
{
    use PublishesCatalogFixtures;

    private const ACCOUNT = '/api/fa/v1/account';

    private const QUEUE = '/api/v1/admin/reviews';

    private const PHONE = '09121234567';

    private User $buyer;

    private int $products = 0;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('review_images');
        $this->admin->givePermissionTo(['panel.reviews.view', 'panel.reviews.approve']);
        $this->buyer = $this->customer(self::PHONE);
        $this->actingAs($this->buyer, 'api');
    }

    public function test_only_a_buyer_who_received_the_item_reviews_it_once(): void
    {
        $product = $this->product();
        $url = self::ACCOUNT."/reviews/ready/{$product['product']}";
        $this->order($this->buyer, $product, delivered: false);

        $this->getJson(self::ACCOUNT."/reviews/state/ready/{$product['product']}")->assertOk()->assertJsonPath('can_review', false);
        $this->postJson($url, ['rating' => 5, 'version' => 0])->assertForbidden();

        $this->order($this->buyer, $product);
        $this->getJson(self::ACCOUNT.'/reviews')->assertOk()->assertJsonCount(1, 'waiting')
            ->assertJsonPath('waiting.0.item', $product['product'])->assertJsonPath('waiting.0.color', 'قرمز');
        $this->postJson($url, ['version' => 0])->assertUnprocessable()->assertJsonValidationErrors('rating');
        $this->postJson($url, ['rating' => 6, 'version' => 0])->assertJsonValidationErrors('rating');
        $this->postJson($url, ['rating' => '۴', 'version' => 0])->assertOk();
        // A second review of the same item, as from a second tab, is refused.
        $this->postJson($url, ['rating' => 1, 'version' => 0])->assertStatus(409);
        $this->assertSame(1, DB::table('catalog_reviews')->count());
        $this->getJson(self::ACCOUNT.'/reviews')->assertJsonCount(0, 'waiting')->assertJsonPath('reviews.0.status', 'pending')
            ->assertJsonPath('reviews.0.can_delete', true);
        // Nothing is public before approval.
        $this->getJson("/api/v1/catalog-reviews/ready/{$product['product']}")->assertOk()->assertJsonPath('summary.count', 0)->assertJsonCount(0, 'data');

        $this->actingAs($this->customer(), 'api');
        $this->deleteJson(self::ACCOUNT.'/reviews/1')->assertNotFound();
        $this->actingAs($this->buyer, 'api');
        $this->deleteJson(self::ACCOUNT.'/reviews/1')->assertNoContent();
        $this->assertSame(0, DB::table('catalog_reviews')->count());
    }

    public function test_an_item_designed_by_the_buyer_is_reviewed_as_its_raw_model(): void
    {
        $product = $this->product();
        $this->order($this->buyer, ['product' => null] + $product);

        $this->getJson(self::ACCOUNT.'/reviews')->assertOk()->assertJsonPath('waiting.0.type', 'raw')
            ->assertJsonPath('waiting.0.item', $product['model']);
        $this->postJson(self::ACCOUNT."/reviews/raw/{$product['model']}", ['rating' => 5, 'version' => 0])->assertOk();
        $this->postJson(self::ACCOUNT."/reviews/ready/{$product['product']}", ['rating' => 5, 'version' => 0])->assertForbidden();
    }

    public function test_the_published_version_stays_until_a_newer_one_is_approved_and_the_average_counts_only_it(): void
    {
        $product = $this->product();
        $public = "/api/v1/catalog-reviews/ready/{$product['product']}";
        $url = self::ACCOUNT."/reviews/ready/{$product['product']}";
        $this->order($this->buyer, $product);
        $this->post($url, ['rating' => 5, 'body' => 'عالی بود', 'version' => 0, 'images' => [
            UploadedFile::fake()->image('a.jpg', 2000, 1000), UploadedFile::fake()->image('b.png', 300, 300),
        ]], ['Accept' => 'application/json'])->assertOk();
        $images = json_decode(DB::table('catalog_reviews')->value('images'), true);
        $this->assertCount(2, $images);
        // Another buyer's review counts in the average too.
        $other = $this->customer();
        $this->order($other, $product);
        $this->actingAs($other, 'api')->postJson($url, ['rating' => 2, 'version' => 0])->assertOk();

        $this->actingAs($this->admin, 'api');
        $queue = $this->getJson(self::QUEUE.'/review')->assertOk()->assertJsonPath('total', 2)->assertJsonPath('data.0.id', 1);
        $this->assertStringNotContainsString(self::PHONE, $queue->getContent());
        $open = $this->getJson(self::QUEUE.'/review/1')->assertOk()->assertJsonPath('rating', 5)->assertJsonPath('published', null);
        $this->assertStringNotContainsString(self::PHONE, $open->getContent());
        $this->postJson(self::QUEUE.'/review/1', ['action' => 'reject', 'version' => 1])->assertJsonValidationErrors('reason');
        // Hide one picture, approve the rest; the next waiting item comes back.
        $this->postJson(self::QUEUE.'/review/1', ['action' => 'approve', 'version' => 1, 'hidden' => [$images[0]]])
            ->assertOk()->assertJsonPath('next', 2);
        $this->postJson(self::QUEUE.'/review/1', ['action' => 'reject', 'version' => 1, 'reason' => 'x'])->assertStatus(409);
        $this->postJson(self::QUEUE.'/review/2', ['action' => 'approve', 'version' => 1])->assertOk()->assertJsonPath('next', null);
        $this->assertSame(1, $this->notices($this->buyer, 'comment_result'));

        $page = $this->getJson($public)->assertOk()->assertJsonPath('summary.count', 2)->assertJsonPath('summary.average', 3.5)
            ->assertJsonPath('summary.stars.0.percent', 50)->assertJsonCount(1, 'summary.photos')->assertJsonPath('total', 2);
        $this->assertStringNotContainsString(self::PHONE, $page->getContent());
        $first = collect($page->json('data'))->firstWhere('rating', 5);
        $this->assertSame('Sara M.', str_replace('سارا م.', 'Sara M.', $first['name']));
        $this->assertSame('قرمز', $first['color']);
        $this->assertCount(1, $first['images']);
        $this->get($first['images'][0])->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->get("/api/v1/review-images/1/{$images[0]}")->assertNotFound();
        $this->getJson("$public?sort=lowest")->assertJsonPath('data.0.rating', 2);
        $this->getJson("$public?sort=highest")->assertJsonPath('data.0.rating', 5);
        $this->getJson("$public?photos=1")->assertJsonPath('total', 1);
        $this->getJson("$public?limit=1")->assertJsonCount(1, 'data')->assertJsonPath('total', 2);

        // An edit waits for approval; the site keeps the old text and rating.
        $this->actingAs($this->buyer, 'api')->postJson($url, ['rating' => 1, 'body' => 'نظرم عوض شد', 'version' => 2, 'keep' => [$images[1]]])->assertOk();
        $this->getJson($public)->assertJsonPath('summary.average', 3.5)->assertJsonPath('summary.photos.0.review.body', 'عالی بود');
        $this->getJson(self::ACCOUNT.'/reviews')->assertJsonPath('reviews.0.status', 'pending')->assertJsonPath('reviews.0.can_delete', false);
        $this->deleteJson(self::ACCOUNT.'/reviews/1')->assertStatus(409);

        // A refused edit shows the reason and leaves the published version.
        $this->actingAs($this->admin, 'api')->getJson(self::QUEUE.'/review/1')->assertJsonPath('published.rating', 5);
        $this->postJson(self::QUEUE.'/review/1', ['action' => 'reject', 'version' => 3, 'reason' => 'متن نامناسب'])->assertOk();
        $this->actingAs($this->buyer, 'api')->getJson(self::ACCOUNT.'/reviews')->assertJsonPath('reviews.0.status', 'rejected')
            ->assertJsonPath('reviews.0.reason', 'متن نامناسب')->assertJsonPath('reviews.0.published', true);
        $this->getJson($public)->assertJsonPath('summary.average', 3.5);

        // Sent again and approved, the new rating replaces the old one.
        $this->postJson($url, ['rating' => 4, 'body' => 'خوب', 'version' => 4])->assertOk();
        $this->actingAs($this->admin, 'api')->postJson(self::QUEUE.'/review/1', ['action' => 'approve', 'version' => 5])->assertOk();
        $this->getJson($public)->assertJsonPath('summary.average', 3)->assertJsonCount(0, 'summary.photos');
        Storage::disk('review_images')->assertMissing("reviews/1/{$images[1]}.webp");
    }

    public function test_pictures_are_limited_to_five_real_images(): void
    {
        $product = $this->product();
        $url = self::ACCOUNT."/reviews/ready/{$product['product']}";
        $this->order($this->buyer, $product);
        $picture = fn () => UploadedFile::fake()->image('a.jpg', 50, 50);

        $this->post($url, ['rating' => 5, 'version' => 0, 'images' => array_map($picture, range(1, 6))],
            ['Accept' => 'application/json'])->assertJsonValidationErrors('images');
        $this->post($url, ['rating' => 5, 'version' => 0, 'images' => [UploadedFile::fake()->create('a.txt', 1, 'text/plain')]],
            ['Accept' => 'application/json'])->assertJsonValidationErrors('images.0');
        $this->post($url, ['rating' => 5, 'version' => 0, 'images' => array_map($picture, range(1, 5))], ['Accept' => 'application/json'])->assertOk();
        $keep = json_decode(DB::table('catalog_reviews')->value('images'), true);
        $this->post($url, ['rating' => 5, 'version' => 1, 'keep' => $keep, 'images' => [$picture()]], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors('images');
        $this->assertCount(5, Storage::disk('review_images')->allFiles());
    }

    public function test_a_question_is_answered_once_and_published_with_the_answer(): void
    {
        $product = $this->product();
        $public = "/api/v1/catalog-questions/ready/{$product['product']}";
        $url = self::ACCOUNT."/questions/ready/{$product['product']}";
        // No purchase is needed to ask.
        $this->postJson($url, ['body' => '  '])->assertUnprocessable();
        foreach (['اول', 'دوم', 'سوم', 'چهارم', 'پنجم'] as $body) {
            $this->postJson($url, ['body' => $body])->assertOk();
            $this->travel(1)->minutes();
        }
        $this->getJson($public)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::ACCOUNT.'/reviews')->assertJsonCount(5, 'questions')->assertJsonPath('questions.0.status', 'pending');
        $this->deleteJson(self::ACCOUNT.'/questions/5')->assertNoContent();

        $this->actingAs($this->admin, 'api');
        $this->getJson(self::QUEUE.'/question')->assertOk()->assertJsonPath('data.0.id', 1)->assertJsonPath('counts.question', 4);
        $this->postJson(self::QUEUE.'/question/1', ['action' => 'hide'])->assertJsonValidationErrors('reason');
        foreach ([1, 2, 3] as $id) $this->postJson(self::QUEUE."/question/$id", ['action' => 'answer', 'answer' => "پاسخ $id"])->assertOk();
        $this->postJson(self::QUEUE.'/question/4', ['action' => 'hide', 'reason' => 'تکراری'])->assertOk()->assertJsonPath('next', null);
        $this->postJson(self::QUEUE.'/question/1', ['action' => 'answer', 'answer' => 'دوباره'])->assertStatus(409);
        $this->assertSame(3, $this->notices($this->buyer, 'question_answer'));

        // Newest first, and a question linked from the account is shown even when further down.
        $page = $this->getJson("$public?limit=1")->assertOk()->assertJsonPath('total', 3)->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.body', 'سوم')->assertJsonPath('data.0.answer', 'پاسخ 3');
        $this->assertStringNotContainsString(self::PHONE, $page->getContent());
        $this->getJson("$public?limit=1&focus=1")->assertJsonCount(3, 'data');
        $this->actingAs($this->buyer, 'api');
        $this->deleteJson(self::ACCOUNT.'/questions/1')->assertStatus(409);
        $this->getJson(self::ACCOUNT.'/reviews')->assertJsonPath('questions.0.status', 'hidden')
            ->assertJsonPath('questions.1.answer', 'پاسخ 3');
    }

    public function test_the_queue_is_for_permitted_staff_and_shows_who_opened_an_item(): void
    {
        $product = $this->product();
        $this->postJson(self::ACCOUNT."/questions/ready/{$product['product']}", ['body' => 'سؤال'])->assertOk();
        $this->getJson(self::QUEUE.'/question')->assertForbidden();

        $viewer = User::create(['first_name' => 'Second', 'last_name' => 'Colleague', 'type' => 'admin', 'user_type' => 'Admin',
            'is_active' => true, 'email' => 'second@example.test', 'password' => bcrypt('local')]);
        $viewer->givePermissionTo('panel.reviews.view');
        $this->actingAs($viewer, 'api')->getJson(self::QUEUE.'/question/1')->assertOk()->assertJsonPath('reviewer', null);
        $this->postJson(self::QUEUE.'/question/1', ['action' => 'answer', 'answer' => 'x'])->assertForbidden();
        $this->actingAs($this->admin, 'api')->getJson(self::QUEUE.'/question/1')->assertJsonPath('reviewer', 'Second Colleague');
        $this->getJson(self::QUEUE.'/question')->assertJsonPath('data.0.reviewer', 'Second Colleague');
        $this->travel(16)->minutes();
        $this->getJson(self::QUEUE.'/question/1')->assertJsonPath('reviewer', null);
    }

    public function test_a_new_question_notice_leads_staff_to_the_question_queue(): void
    {
        $product = $this->product();
        $this->postJson(self::ACCOUNT."/questions/ready/{$product['product']}", ['body' => 'سؤال'])->assertOk();

        $this->actingAs($this->admin, 'api')->getJson('/api/v1/admin/notifications/management')->assertOk()
            ->assertJsonPath('data.inbox.0.path', '/grdl-pnl/reviews/?type=question');
        $this->assertSame('reviews', DB::table('notifications')->where('notifiable_id', $this->admin->id)->value('notice_section'));
    }

    public function test_review_pictures_are_checked_and_lose_their_hidden_camera_data(): void
    {
        $product = $this->product();
        $url = self::ACCOUNT."/reviews/ready/{$product['product']}";
        $this->order($this->buyer, $product);
        $send = fn (string $name, string $bytes) => $this->post($url, ['rating' => 5, 'version' => 0,
            'images' => [$this->upload($name, $bytes)]], ['Accept' => 'application/json']);
        ob_start();
        imagejpeg(imagecreatetruecolor(40, 40));
        $jpeg = ob_get_clean();

        // The type is read from the content, whatever the name says.
        $send('a.jpg', '<?php echo 1;')->assertJsonValidationErrors('images.0');
        $send('a.png', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')->assertJsonValidationErrors('images.0');
        $send('a.jpg', "GIF89a\x01\x00\x01\x00\x00\x00\x00;")->assertJsonValidationErrors('images.0');
        $send('a.jpg', $jpeg.str_repeat('0', 2 * 1024 * 1024))->assertJsonValidationErrors('images.0');

        // A camera's position block and anything added after the picture stay behind.
        $gps = "II*\0".pack('V', 8).pack('vvvVVV', 1, 0x8825, 4, 1, 26, 0)
            .pack('vvvV', 1, 1, 2, 2)."N\0\0\0".pack('V', 0).'GPS 35.6892,51.3890';
        $segment = "Exif\0\0".$gps;
        $photo = substr($jpeg, 0, 2)."\xFF\xE1".pack('n', strlen($segment) + 2).$segment.substr($jpeg, 2).'<?php echo 1;';
        $send('a.jpg', $photo)->assertOk();

        $files = Storage::disk('review_images')->allFiles();
        $this->assertCount(1, $files);
        $stored = Storage::disk('review_images')->get($files[0]);
        $this->assertSame('WEBP', substr($stored, 8, 4));
        foreach (['Exif', 'EXIF', 'XMP', 'GPS', '35.6892', '<?php'] as $hidden) {
            $this->assertStringNotContainsString($hidden, $stored);
        }
    }

    public function test_review_and_question_text_stays_plain_text(): void
    {
        $product = $this->product();
        $text = '<script>alert(1)</script><img src=x onerror=alert(2)>';
        $this->order($this->buyer, $product);
        $id = $this->postJson(self::ACCOUNT."/reviews/ready/{$product['product']}", ['rating' => 5, 'body' => $text, 'version' => 0])
            ->assertOk()->json('id');
        $question = $this->postJson(self::ACCOUNT."/questions/ready/{$product['product']}", ['body' => $text])->assertOk()->json('id');
        $this->actingAs($this->admin, 'api')->postJson(self::QUEUE."/review/$id", ['action' => 'approve', 'version' => 1])->assertOk();
        $this->postJson(self::QUEUE."/question/$question", ['action' => 'answer', 'answer' => $text])->assertOk();

        // Sent only as data in JSON; the pages print it as text (src/lib/reviewText.test.ts).
        foreach (['reviews' => 'data.0.body', 'questions' => 'data.0.answer'] as $list => $key) {
            $this->getJson("/api/v1/catalog-$list/ready/{$product['product']}")->assertOk()
                ->assertHeader('Content-Type', 'application/json')->assertJsonPath($key, $text);
        }
    }

    public function test_the_order_page_offers_a_review_until_everything_is_reviewed(): void
    {
        $product = $this->product();
        $order = $this->order($this->buyer, $product, delivered: false);
        $this->getJson(self::ACCOUNT."/orders/$order")->assertOk()->assertJsonPath('can_review', false);
        DB::table('orders')->where('id', $order)->update(['status' => 'delivered', 'delivered_at' => now()]);
        $this->getJson(self::ACCOUNT."/orders/$order")->assertJsonPath('can_review', true);
        $this->postJson(self::ACCOUNT."/reviews/ready/{$product['product']}", ['rating' => 3, 'version' => 0])->assertOk();
        $this->getJson(self::ACCOUNT."/orders/$order")->assertJsonPath('can_review', false);
    }

    public function test_sales_count_paid_uncancelled_units_of_the_last_90_days_for_products_models_and_designs(): void
    {
        $this->submit($this->draft);
        $this->actingAs($this->admin, 'api')->postJson(self::ADMIN.'/1/decision', ['revision' => 2, 'decision' => 'approve'])->assertOk();
        $link = DB::table('studio_work_products')->orderBy('product_model_id')->first();
        $studio = $this->sold($link->product_id);
        $version = DB::table('products')->where('id', $link->product_id)->value('design_version_id');

        $this->order($this->buyer, $studio, quantity: 2, delivered: false);
        // A gallery design placed by a buyer on the raw model, twice on one item.
        $this->order($this->buyer, ['product' => null] + $studio, quantity: 3,
            design: ['pages' => [[['design' => $version], ['design' => $version]]]]);
        $this->order($this->buyer, $studio, quantity: 7, status: 'cancelled');
        $this->order($this->buyer, $studio, quantity: 7, status: 'refunded');
        $this->order($this->buyer, $studio, quantity: 7, paid: false);
        $this->order($this->buyer, $studio, quantity: 7, paidAt: now()->subDays(91));
        $this->artisan('catalog:sales')->assertOk();

        $this->assertSame([$link->product_id => 2], SalesRanking::units('ready'));
        $this->assertSame([$studio['model'] => 5], SalesRanking::units('raw'));
        $this->assertSame([(int) $link->studio_work_id => 5], SalesRanking::units('design'));
        // The raw model that sold leads its list, although another one is newer.
        $this->assertSame($studio['model'], $this->getJson('/api/v1/catalog-listing?type=raw&sort=bestseller')->assertOk()->json('data.0.id'));
        $this->assertNotSame($studio['model'], $this->getJson('/api/v1/catalog-listing?type=raw')->json('data.0.id'));
    }

    public function test_bestsellers_lead_every_listing_and_the_row_hides_below_three_sold_products(): void
    {
        [$first, $second, $third] = [$this->product(), $this->product(), $this->product()];
        $this->order($this->buyer, $first, quantity: 5);
        $this->order($this->buyer, $second, quantity: 1);
        app(SalesRanking::class)->refresh();
        $row = '/api/v1/catalog-listing?type=ready&hub=1&sort=bestseller';
        $this->getJson($row)->assertOk()->assertJsonCount(0, 'data');

        $this->order($this->buyer, $third, quantity: 3);
        app(SalesRanking::class)->refresh();
        $ids = [$first['product'], $third['product'], $second['product']];
        $this->assertSame($ids, array_column($this->getJson($row)->assertOk()->json('data'), 'id'));
        $newest = [$third['product'], $second['product'], $first['product']];
        $this->assertSame($newest, array_column($this->getJson('/api/v1/catalog-listing?type=ready')->json('data'), 'id'));
        $this->assertSame($ids, array_column($this->getJson('/api/v1/catalog-listing?type=ready&sort=bestseller')->json('data'), 'id'));
        $this->assertSame($ids, array_column($this->getJson('/api/v1/products?sort=bestseller')->assertOk()->json('data'), 'id'));
    }

    public function test_the_highest_rated_come_first_and_unrated_products_last(): void
    {
        [$first, $second, $third] = [$this->product(), $this->product(), $this->product()];
        foreach ([[$first, 3], [$second, 5]] as [$product, $rating]) {
            $this->review($product, $rating);
        }
        $ids = [$second['product'], $first['product'], $third['product']];
        $this->assertSame($ids, array_column($this->getJson('/api/v1/catalog-listing?type=ready&sort=rating')->assertOk()->json('data'), 'id'));
        $this->assertSame($ids, array_column($this->getJson('/api/v1/products?sort=rating')->assertOk()->json('data'), 'id'));
    }

    public function test_bought_together_needs_three_orders_and_admin_picks_come_first(): void
    {
        [$main, $often, $sometimes, $chosen] = [$this->product(), $this->product(), $this->product(), $this->product()];
        foreach (range(1, 3) as $i) $this->order($this->buyer, $main, also: [$often]);
        foreach (range(1, 2) as $i) $this->order($this->buyer, $main, also: [$sometimes]);
        app(SalesRanking::class)->refresh();
        $rows = "/api/v1/products/{$main['product']}/rows";
        // The same category also feeds "similar", which takes its products first.
        DB::table('product_related')->insert(['product_id' => $main['product'], 'related_product_id' => $this->product()['product'], 'position' => 0]);
        // One eligible product is not enough for a row.
        $this->getJson($rows)->assertOk()->assertJsonCount(0, 'companions');

        DB::table('product_companions')->insert(['product_id' => $main['product'], 'related_product_id' => $chosen['product'], 'position' => 0]);
        $this->assertSame([$chosen['product'], $often['product']], array_column($this->getJson($rows)->json('companions'), 'id'));
    }

    public function test_a_display_name_never_carries_a_phone_number(): void
    {
        $this->assertSame('کاربر گردالو', Subjects::displayName('09121234567', null, 'fa'));
        $this->assertSame('علی', Subjects::displayName('علی ۰۹۱۲۱۲۳۴۵۶۷', '+989121234567', 'fa'));
        $this->assertSame('Gerdalo customer', Subjects::displayName('', 'Rezaei', 'en'));
    }

    private function upload(string $name, string $bytes): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'review');
        file_put_contents($path, $bytes);

        return new UploadedFile($path, $name, null, null, true);
    }

    private function customer(?string $phone = null): User
    {
        $user = User::create(['first_name' => 'سارا', 'last_name' => 'محمدی', 'type' => 'customer', 'is_active' => true,
            'email' => Str::uuid().'@example.test', 'password' => bcrypt('local')]);
        $user->forceFill(['phone' => $phone ?? '0913'.random_int(1000000, 9999999)])->save();

        return $user;
    }

    /** @return array{product: int, variant: int, source: int, model: int} a ready product with its own raw stock */
    private function product(): array
    {
        $category = Category::firstOrCreate(['slug' => 'mugs'], ['name' => 'Mugs', 'is_active' => true]);
        $slug = 'p'.Str::lower(Str::random(8));
        $model = ProductModel::create(['category_id' => $category->id, 'name' => $slug, 'slug' => "$slug-model"]);
        $variant = DB::table('catalog_variants')->insertGetId(['product_model_id' => $model->id, 'sku' => $slug,
            'price_toman' => 1000, 'stock' => 10, 'is_active' => true, 'selection_enabled' => true]);
        // Each one published a little later than the one before; the database clock is real, so it stays in the past.
        $product = DB::table('products')->insertGetId(['product_model_id' => $model->id, 'name' => $slug, 'title' => $slug,
            'slug' => $slug, 'description' => 'd', 'status' => 'published', 'is_visible' => true, 'published_at' => now()->subDay()->addSeconds(++$this->products)]);
        $this->publishProductFixture($product);

        return ['product' => $product, 'variant' => $variant, 'source' => $variant, 'model' => (int) $model->id];
    }

    /** The order columns of a product made by the studio. */
    private function sold(int $product): array
    {
        $variant = DB::table('catalog_variants')->where('product_model_id', DB::table('products')->where('id', $product)->value('product_model_id'))->first();
        $source = DB::table('catalog_variants')->find($variant->source_variant_id ?? $variant->id);

        return ['product' => $product, 'variant' => (int) $variant->id, 'source' => (int) $source->id, 'model' => (int) $source->product_model_id];
    }

    private function order(User $user, array $product, int $quantity = 1, bool $delivered = true, ?string $status = null, bool $paid = true,
        $paidAt = null, ?array $design = null, array $also = []): int
    {
        $order = new Order;
        $order->forceFill([
            'user_id' => $user->id, 'status' => $status ?? ($delivered ? 'delivered' : ($paid ? 'paid' : 'pending_payment')),
            'total_toman' => 1000, 'quote' => Str::random(32), 'paid_at' => $paid ? ($paidAt ?? now()) : null,
            'delivered_at' => $delivered && $status === null ? now() : null, 'amounts' => ['original' => 1000, 'product_discount' => 0,
                'code_discount' => 0, 'shipping' => 0, 'payable' => 1000],
            'snapshot' => ['recipient' => ['name' => 'x', 'phone' => null], 'address' => [], 'code' => null,
                'delivery' => ['kind' => 'post', 'name' => ['fa' => 'پست', 'en' => 'Post'], 'from' => '2027-01-01', 'to' => '2027-01-03', 'date' => null, 'slot' => null]],
        ])->save();
        foreach ([$product, ...$also] as $line) {
            DB::table('order_lines')->insert([
                'order_id' => $order->id, 'cart_line_id' => (string) Str::uuid(), 'variant_id' => $line['variant'],
                'source_variant_id' => $line['source'], 'product_id' => $line['product'],
                'design' => $design ? json_encode($design) : null,
                'label' => json_encode(['fa' => ['name' => 'کالا', 'color' => 'قرمز', 'size' => 'M'], 'en' => ['name' => 'Item', 'color' => 'Red', 'size' => 'M'], 'image' => null]),
                'quantity' => $quantity, 'unit_toman' => 1000, 'original_toman' => 1000, 'total_toman' => 1000, 'pricing' => '{}',
            ]);
        }

        return $order->id;
    }

    private function review(array $product, int $rating): void
    {
        $this->order($this->buyer, $product);
        $id = $this->actingAs($this->buyer, 'api')->postJson(self::ACCOUNT."/reviews/ready/{$product['product']}",
            ['rating' => $rating, 'version' => 0])->assertOk()->json('id');
        $this->actingAs($this->admin, 'api')->postJson(self::QUEUE."/review/$id", ['action' => 'approve', 'version' => 1])->assertOk();
        $this->actingAs($this->buyer, 'api');
    }

    private function notices(User $user, string $event): int
    {
        return $user->notifications()->get()->where('data.kind', $event)->count();
    }
}
