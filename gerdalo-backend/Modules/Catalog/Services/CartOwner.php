<?php

namespace Modules\Catalog\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** A signed-in buyer or the browser of a guest. */
final class CartOwner
{
    private function __construct(public readonly ?int $user, public readonly ?string $guest) {}

    public static function user(int $id): self
    {
        return new self($id, null);
    }

    public static function guest(string $key): self
    {
        return new self(null, hash('sha256', $key));
    }

    public function columns(): array
    {
        return ['user_id' => $this->user, 'guest_hash' => $this->guest];
    }

    public function lines(): Builder
    {
        $query = DB::table('cart_lines');

        return $this->user ? $query->where('user_id', $this->user) : $query->where('guest_hash', $this->guest);
    }

    public function key(): string
    {
        return $this->user ? 'u'.$this->user : 'g'.$this->guest;
    }
}
