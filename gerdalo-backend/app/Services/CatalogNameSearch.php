<?php

namespace App\Services;

use Illuminate\Database\Query\Builder;

final class CatalogNameSearch
{
    private const MAP = [
        ...\App\Support\InputText::DIGITS,
        'ي' => 'ی', 'ى' => 'ی', 'ك' => 'ک',
        "\t" => ' ', "\r" => ' ', "\n" => ' ', "\v" => ' ', "\f" => ' ',
        "\u{00a0}" => ' ', "\u{202f}" => ' ', "\u{200c}" => ' ', "\x1f" => '',
    ];

    public static function apply(Builder $query, string $input, string ...$columns): void
    {
        $term = trim(preg_replace('/ +/', ' ', strtr($input, self::MAP)));
        if ($term === '') {
            return;
        }
        $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $term).'%';

        $query->where(function (Builder $matches) use ($columns, $pattern) {
            foreach ($columns as $column) {
                $sql = $column;
                $bindings = [];
                foreach (self::MAP as $from => $to) {
                    $sql = "REPLACE($sql, ?, ?)";
                    array_push($bindings, $from, $to);
                }
                // Remove the boundaries between adjacent spaces in SQLite and MySQL.
                $sql = "TRIM(REPLACE(REPLACE(REPLACE($sql, ?, ?), ?, ?), ?, ?))";
                array_push($bindings, ' ', " \x1f", "\x1f ", '', "\x1f", '', $pattern);
                $matches->orWhereRaw("$sql LIKE ? ESCAPE '!'", $bindings);
            }
        });
    }
}
