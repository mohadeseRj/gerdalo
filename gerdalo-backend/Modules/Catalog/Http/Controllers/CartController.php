<?php

namespace Modules\Catalog\Http\Controllers;

use Closure;
use GdImage;
use Illuminate\Http\Request;
use Modules\Catalog\Services\Cart;
use Modules\Catalog\Services\CartError;
use Modules\Catalog\Services\CartOwner;
use Modules\Catalog\Services\Checkout;
use Modules\Catalog\Services\EditorProjects;
use Modules\Catalog\Services\Shipping;
use Modules\Users\Models\User;

final class CartController
{
    use ResolvesBuyer;

    public function __construct(private readonly Cart $cart) {}

    private function guest(Request $request): ?CartOwner
    {
        $key = $request->header('X-Cart-Key', '');

        return preg_match('/^[a-f0-9]{64}$/D', $key) ? CartOwner::guest($key) : null;
    }

    private function owner(Request $request, bool $member = false): CartOwner
    {
        $user = $this->member($request);
        abort_if($member && !$user, 401);
        $owner = $user ? CartOwner::user($user->id) : $this->guest($request);
        abort_unless($owner, 422);

        return $owner;
    }

    private function locale(Request $request): string
    {
        return $request->query('locale') === 'en' ? 'en' : 'fa';
    }

    private function answer(Closure $action)
    {
        $this->cart->sweep();
        try {
            $data = $action();
            $status = isset($data['refused']) ? 409 : 200;
        } catch (CartError $error) {
            $data = ['code' => $error->reason] + $error->data;
            $status = $error->status;
        }

        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request)
    {
        $owner = $this->owner($request);

        return $this->answer(fn () => $this->cart->show($owner, $this->locale($request)));
    }

    public function add(Request $request)
    {
        $owner = $this->owner($request);
        $data = $request->validate([
            'product_id' => 'required|integer|min:1', 'variant_id' => 'required|integer|min:1', 'expected' => 'required|integer|min:0',
        ]);

        return $this->answer(fn () => $this->cart->add($owner, (int) $data['product_id'], (int) $data['variant_id'],
            (int) $data['expected'], $this->locale($request)));
    }

    public function addPack(Request $request)
    {
        $owner = $this->owner($request);
        $data = $request->validate([
            'variant_id' => 'required|integer|min:1', 'pack_id' => 'required|integer|min:1', 'urgent' => 'required|boolean',
            'quantity' => 'required|integer|between:1,1000000', 'expected' => 'required|integer|min:0',
            'expected_pack' => 'required|integer|min:0',
        ]);

        return $this->answer(fn () => $this->cart->addPack($owner, (int) $data['variant_id'], (int) $data['pack_id'],
            (bool) $data['urgent'], (int) $data['quantity'], (int) $data['expected'], (int) $data['expected_pack'], $this->locale($request)));
    }

    public function urgent(Request $request, string $line)
    {
        $owner = $this->owner($request);
        $urgent = (bool) $request->validate(['urgent' => 'required|boolean'])['urgent'];

        return $this->answer(fn () => $this->cart->setUrgent($owner, $line, $urgent, $this->locale($request)));
    }

    public function quantity(Request $request, string $line)
    {
        $owner = $this->owner($request);
        $quantity = (int) $request->validate(['quantity' => 'required|integer|between:1,1000000'])['quantity'];

        return $this->answer(fn () => $this->cart->setQuantity($owner, $line, $quantity, $this->locale($request)));
    }

    public function remove(Request $request, ?string $line = null)
    {
        $owner = $this->owner($request);

        return $this->answer(fn () => $this->cart->remove($owner, $line, $this->locale($request)));
    }

    public function restore(Request $request, ?string $line = null)
    {
        $owner = $this->owner($request);

        return $this->answer(fn () => $this->cart->restore($owner, $line, $this->locale($request)));
    }

    public function dismiss(Request $request, string $line)
    {
        $owner = $this->owner($request);

        return $this->answer(fn () => $this->cart->dismiss($owner, $line, $this->locale($request)));
    }

    public function merge(Request $request)
    {
        $owner = $this->owner($request, true);
        $guest = $this->guest($request);
        abort_unless($guest, 422);

        return $this->answer(fn () => $this->cart->merge($owner, $guest, $this->locale($request)));
    }

    public function reserve(Request $request)
    {
        $owner = $this->owner($request, true);

        return $this->answer(fn () => $this->cart->reserve($owner, $this->locale($request)));
    }

    public function shipping(Request $request, Shipping $shipping)
    {
        return $this->shippingAction($request, fn ($user, $cart, $locale) => $shipping->state($user, $cart, $locale));
    }

    public function selectShipping(Request $request, Shipping $shipping)
    {
        $choice = $request->validate([
            'address_id' => 'sometimes|integer|min:1', 'method_id' => 'sometimes|integer|min:1',
            'date' => 'required_with:slot|date_format:Y-m-d', 'slot' => 'required_with:date|string|max:11',
        ]);

        return $this->shippingAction($request, fn ($user, $cart, $locale) => $shipping->select($user, $cart, $choice, $locale));
    }

    public function confirmShipping(Request $request, Shipping $shipping)
    {
        return $this->shippingAction($request, fn ($user, $cart, $locale) => $shipping->confirm($user, $cart, $locale));
    }

    public function checkout(Request $request, Checkout $checkout)
    {
        return $this->shippingAction($request, fn ($user, $cart, $locale) => $checkout->state($user, $cart, $locale), basis: true);
    }

    public function applyCode(Request $request, Checkout $checkout)
    {
        $code = $request->validate(['code' => 'required|string|max:80'])['code'];

        return $this->shippingAction($request, fn ($user, $cart, $locale) => $checkout->apply($user, $cart, $code, $locale), basis: true);
    }

    public function removeCode(Request $request, Checkout $checkout)
    {
        return $this->shippingAction($request, fn ($user, $cart, $locale) => $checkout->remove($user, $cart, $locale), basis: true);
    }

    private function shippingAction(Request $request, Closure $action, bool $basis = false)
    {
        $owner = $this->owner($request, true);
        $user = $this->member($request);
        $locale = $this->locale($request);

        return $this->answer(fn () => $action($user, $this->cart->show($owner, $locale, $basis), $locale));
    }

    public function addDesigns(Request $request)
    {
        $owner = $this->owner($request, true);
        $data = $request->validate([
            'project' => 'required|uuid', 'revision' => 'required|integer|min:0', 'consent' => 'accepted',
            'items' => 'required|list|array|min:1|max:5',
            'items.*.index' => 'required|integer|between:0,4|distinct', 'items.*.expected' => 'required|integer|min:0',
        ]);
        $expected = array_map('intval', array_column($data['items'], 'expected', 'index'));

        return $this->answer(fn () => $this->cart->addDesigns($owner, $data['project'], (int) $data['revision'],
            $expected, $this->locale($request)));
    }

    public function updateDesign(Request $request, string $line)
    {
        $owner = $this->owner($request, true);
        $data = $request->validate(['revision' => 'required|integer|min:0', 'expected' => 'required|integer|min:0', 'consent' => 'accepted']);

        return $this->answer(fn () => $this->cart->updateDesign($owner, $line, (int) $data['revision'],
            (int) $data['expected'], $this->locale($request)));
    }

    /** A small picture of one printed side; gallery art is served marked, never as the print file. */
    public function preview(Request $request, string $line, int $page)
    {
        $owner = $this->owner($request, true);
        $row = $owner->lines()->where('id', $line)->whereNotNull('project_id')->first();
        abort_unless($row, 404);
        $disk = EditorProjects::disk();
        $path = EditorProjects::folder($row->project_id)."/print/$row->print_revision/0-$page";
        $small = "$path.thumb.png";
        if (!$disk->exists($small)) {
            $source = $disk->exists("$path.proof.png") ? "$path.proof.png" : "$path.png";
            abort_unless($disk->exists($source), 404);
            $disk->put($small, $this->shrink(imagecreatefromstring($disk->get($source))));
        }

        return $disk->response($small, null, [
            'Content-Type' => 'image/png', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function shrink(GdImage $image): string
    {
        $scale = min(1, 500 / max(imagesx($image), imagesy($image)));
        $width = max(1, (int) round(imagesx($image) * $scale));
        $height = max(1, (int) round(imagesy($image) * $scale));
        $small = imagecreatetruecolor($width, $height);
        imagealphablending($small, false);
        imagesavealpha($small, true);
        imagecopyresampled($small, $image, 0, 0, 0, 0, $width, $height, imagesx($image), imagesy($image));
        ob_start();
        imagepng($small);

        return ob_get_clean();
    }
}
