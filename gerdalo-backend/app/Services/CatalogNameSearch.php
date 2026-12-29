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

    public static function normalize(string $input): string
    {
        return mb_strtolower(trim(preg_replace('/ +/', ' ', strtr($input, self::MAP))));
    }

    private static function expression(string $column, bool $compact): string
    {
        $sql = $column;
        foreach (self::MAP as $from => $to) {
            $sql = "REPLACE($sql, '$from', '$to')";
        }
        if ($compact) return "LOWER(REPLACE($sql, ' ', ''))";
        // Collapse consecutive spaces on SQLite and MySQL.
        return "LOWER(TRIM(REPLACE(REPLACE(REPLACE($sql, ' ', ' \x1f'), '\x1f ', ''), '\x1f', '')))";
    }

    private static function pattern(string $input, bool $compact): string
    {
        $name = self::normalize($input);
        if ($compact) $name = str_replace(' ', '', $name);
        return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $name);
    }

    public static function apply(Builder $query, string $input, string ...$columns): void
    {
        self::match($query, $input, $columns, false);
    }

    public static function search(Builder $query, string $input, string ...$columns): void
    {
        self::match($query, $input, $columns, true);
    }

    private static function match(Builder $query, string $input, array $columns, bool $compact): void
    {
        if (self::normalize($input) === '') return;
        $pattern = '%'.self::pattern($input, $compact).'%';
        $query->where(function (Builder $matches) use ($columns, $pattern, $compact) {
            foreach ($columns as $column) {
                $matches->orWhereRaw(self::expression($column, $compact)." LIKE ? ESCAPE '!'", [$pattern]);
            }
        });
    }

    /** Exact, prefix, substring, then matches in related fields. */
    public static function rank(Builder $query, string $input, string $column): void
    {
        $name = self::expression($column, true);
        $pattern = self::pattern($input, true);
        $query->selectRaw("CASE WHEN $name = ? THEN 3 WHEN $name LIKE ? ESCAPE '!' THEN 2
            WHEN $name LIKE ? ESCAPE '!' THEN 1 ELSE 0 END AS relevance",
            [str_replace(' ', '', self::normalize($input)), $pattern.'%', '%'.$pattern.'%']);
    }
}
