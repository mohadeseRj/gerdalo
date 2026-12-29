<?php

namespace Modules\Catalog\Services;

use Brick\Math\BigRational as Amount;
use Brick\Math\RoundingMode;
use InvalidArgumentException;

final class PriceEngine
{
    // One row per selected combination. All rates, artwork and charges are resolved server-side.
    public function quote(array $rows): array
    {
        $production = $designs = [];
        $quantity = 0;
        foreach ($rows as $row) {
            $count = $row['quantity'];
            if (!is_int($count) || $count < 1) {
                throw new InvalidArgumentException('Invalid quantity');
            }
            $quantity += $count;
            $model = $row['model'];
            $production[$model] = ($production[$model] ?? 0) + $count;
            foreach (array_keys($row['designs'] ?? []) as $id) {
                $designs[$id] = ($designs[$id] ?? 0) + $count;
            }
        }

        $lines = $partners = [];
        $ledger = array_fill_keys(['production', 'design', 'platform', 'packaging', 'variable'], Amount::of(0));
        $display = array_fill_keys(['production', 'design', 'platform'], 0);
        $total = Amount::of(0);
        foreach ($rows as $row) {
            $table = $row['table'];
            $count = $row['quantity'];
            $volume = $production[$row['model']];
            $base = $this->rate($table['production'], $volume) + ($row['addition'] ?? 0);
            $print = ($row['pack'] ?? false) ? 0 : array_sum($row['print'] ?? []);
            $factor = Amount::of($table['factor'])->dividedBy(100);
            $p1 = ($table['include_print'] ?? false)
                ? $factor->multipliedBy($base + $print)
                : $factor->multipliedBy($base)->plus($print);
            $p2 = Amount::of(0);
            foreach ($row['designs'] ?? [] as $id => $design) {
                $net = Amount::of($this->rate($table['design'], $designs[$id]))
                    ->multipliedBy($design['factor'])->dividedBy(100);
                $p2 = $p2->plus($net);
                $weights = $design['partners'] ?? [];
                if ($weights && (array_sum($weights) !== 10000 || min($weights) < 0)) {
                    throw new InvalidArgumentException('Invalid partner weights');
                }
                foreach ($weights as $partner => $weight) {
                    $partners[$partner] = ($partners[$partner] ?? Amount::of(0))
                        ->plus($net->multipliedBy($count)->multipliedBy($weight)->dividedBy(10000));
                }
            }
            $p3 = Amount::of($this->rate($table['platform'], $quantity));
            $packaging = Amount::of($this->rate($table['packaging'], $volume));
            $baseTotal = $p1->plus($p2)->plus($p3);
            $subtotal = $baseTotal->plus($packaging);
            $variable = $subtotal->multipliedBy($table['rate'])->dividedBy(10000);
            $unit = $subtotal->plus($variable);
            $line = $unit->multipliedBy($count);
            $net = ['production' => $p1, 'design' => $p2, 'platform' => $p3, 'packaging' => $packaging, 'variable' => $variable];
            foreach ($net as $key => $value) {
                $ledger[$key] = $ledger[$key]->plus($value->multipliedBy($count));
            }
            $shown = $this->display($unit, $baseTotal, $p1, $p2);
            foreach ($shown as $key => $value) {
                $display[$key] += $value * $count;
            }
            // The printing inside the production share; discount codes treat it apart from the goods.
            $printed = ($table['include_print'] ?? false) ? $factor->multipliedBy($print) : Amount::of($print);
            $lines[] = [
                'print' => (string) $printed->simplified(),
                'unit' => $this->round($unit), 'total' => $this->round($line), 'display' => $shown,
                'net' => array_map($this->round(...), $net),
                'exact' => array_map(fn (Amount $value) => (string) $value->simplified(), $net),
            ];
            $total = $total->plus($line);
        }
        $display['platform'] = $this->round($total) - $display['production'] - $display['design'];

        return [
            'lines' => $lines, 'total' => $this->round($total), 'display' => $display,
            'ledger' => array_map($this->round(...), $ledger),
            'exact_ledger' => array_map(fn (Amount $value) => (string) $value->simplified(), $ledger),
            'partners' => array_map($this->round(...), $partners),
        ];
    }

    /**
     * The exact net design share of one unit, by row and design; the same rule as quote() (F-349).
     *
     * @return list<array<int, Amount>>
     */
    public function designNets(array $rows): array
    {
        $volumes = [];
        foreach ($rows as $row) {
            foreach (array_keys($row['designs'] ?? []) as $id) {
                $volumes[$id] = ($volumes[$id] ?? 0) + $row['quantity'];
            }
        }

        return array_map(function (array $row) use ($volumes) {
            $nets = [];
            foreach ($row['designs'] ?? [] as $id => $design) {
                $nets[$id] = Amount::of($this->rate($row['table']['design'], $volumes[$id]))
                    ->multipliedBy($design['factor'])->dividedBy(100);
            }

            return $nets;
        }, array_values($rows));
    }

    private function rate(array $tiers, int $volume): int
    {
        foreach (array_reverse($tiers) as $tier) {
            if ($volume >= $tier['from']) {
                return $tier['amount'];
            }
        }
        throw new InvalidArgumentException('Missing price tier');
    }

    private function display(Amount $unit, Amount $base, Amount $production, Amount $design): array
    {
        $first = $base->isZero() ? 0 : $this->round($unit->multipliedBy($production)->dividedBy($base));
        $second = $base->isZero() ? 0 : $this->round($unit->multipliedBy($design)->dividedBy($base));
        return ['production' => $first, 'design' => $second, 'platform' => $this->round($unit) - $first - $second];
    }

    private function round(Amount $amount): int
    {
        return $amount->toScale(0, RoundingMode::HalfUp)->toInt();
    }
}
