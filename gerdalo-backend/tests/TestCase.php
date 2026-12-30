<?php

namespace Tests;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;

abstract class TestCase extends BaseTestCase
{
    /**
     * MariaDB keeps counting ids after a rolled back test, SQLite starts again. Resetting the counters before the
     * test's transaction opens lets the same tests run on the database the site really uses.
     */
    protected function setUpTraits()
    {
        $refreshes = in_array(RefreshDatabase::class, class_uses_recursive(static::class), true);

        if ($refreshes && RefreshDatabaseState::$migrated && in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            $tables = DB::select('select table_name as name from information_schema.tables
                where table_schema = database() and auto_increment > 1');
            foreach ($tables as $table) {
                DB::statement("alter table `{$table->name}` auto_increment = 1");
            }
        }

        return parent::setUpTraits();
    }
}
