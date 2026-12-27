<?php

namespace Tests\Unit;

use Modules\Catalog\Services\PriceEngine;
use PHPUnit\Framework\TestCase;

final class PriceEngineTest extends TestCase
{
    private function mug(int $count, int $factor = 100, int $id = 1): array
    {
        $table = ['factor' => 100, 'rate' => 1000];
        foreach ([
            'production' => [100000, 90000, 80000, 72000, 65000, 60000],
            'design' => [50000, 40000, 30000, 22000, 16000, 12000],
            'platform' => [30000, 24000, 18000, 14000, 10000, 8000],
            'packaging' => [2000, 1800, 1500, 1200, 1000, 800],
        ] as $key => $values) {
            $table[$key] = array_map(fn ($from, $amount) => compact('from', 'amount'), [1, 10, 50, 200, 500, 1000], $values);
        }
        return ['model' => 1, 'quantity' => $count, 'table' => $table, 'designs' => [$id => ['factor' => $factor]]];
    }

    public function test_appendix_a_and_production_change(): void
    {
        $engine = new PriceEngine;
        foreach ([[1,100,200200], [1,200,255200], [1,0,145200], [10,100,171380], [9,100,200200]] as [$count, $factor, $unit]) {
            $quote = $engine->quote([$this->mug($count, $factor)]);
            self::assertSame($unit, $quote['lines'][0]['unit']);
            self::assertSame($unit, array_sum($quote['lines'][0]['display']));
            self::assertSame($count * $unit, $quote['total']);
        }
        $row = $this->mug(1);
        self::assertSame([111222,55611,33367], array_values($engine->quote([$row])['display']));
        $row['table']['production'][0]['amount'] = 110000;
        $quote = $engine->quote([$row]);
        self::assertSame(211200, $quote['total']);
        self::assertSame(50000, $quote['ledger']['design']);
    }

    public function test_mixed_order_and_partners(): void
    {
        $first = $this->mug(700, 120);
        $first['designs'][1]['partners'] = [1 => 7000, 2 => 3000];
        $quote = (new PriceEngine)->quote([$first, $this->mug(300, 100, 2)]);
        self::assertSame([96800,99880], array_column($quote['lines'], 'unit'));
        self::assertSame([67760000,29964000], array_column($quote['lines'], 'total'));
        self::assertSame(97724000, $quote['total']);
        self::assertSame([60000000,20040000,8000000,800000,8884000], array_values($quote['ledger']));
        self::assertSame([9408000,4032000], array_values($quote['partners']));
        self::assertSame([66600300,22244300,8879400], array_values($quote['display']));
    }

    public function test_distinct_works_print_and_unrounded_line_total(): void
    {
        $row = $this->mug(3);
        $row['designs'][2] = ['factor' => 50];
        $row['table']['factor'] = 120;
        $row['addition'] = 1;
        $row['print'] = ['front' => 500, 'back' => 500];
        $quote = (new PriceEngine)->quote([$row]);
        self::assertSame(75000, $quote['lines'][0]['net']['design']);
        self::assertSame(121001, $quote['lines'][0]['net']['production']);
        self::assertSame(752404, $quote['total']);
        self::assertSame($quote['total'], array_sum($quote['display']));
        $row['pack'] = true;
        self::assertSame(120001, (new PriceEngine)->quote([$row])['lines'][0]['net']['production']);
    }
}
