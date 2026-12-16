<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Modules\Catalog\Services\CatalogFilterBackfill;
use RuntimeException;

final class BackfillCatalogFilters extends Command
{
    protected $signature = 'catalog:backfill-filters
        {--apply : Write the relational snapshot}
        {--activate : Refresh the snapshot and switch the filter API atomically}
        {--backup= : Path to a database backup taken before the transfer}';

    protected $description = 'Check or transfer the legacy catalog filter configuration';

    public function handle(CatalogFilterBackfill $backfill): int
    {
        $activate = (bool) $this->option('activate');
        $apply = $activate || (bool) $this->option('apply');
        if ($apply) {
            $backup = $this->option('backup');
            if (! is_string($backup) || ! is_file($backup) || ! is_readable($backup) || ! filesize($backup)) {
                $this->error('Provide a readable database backup with --backup before applying the transfer.');

                return self::FAILURE;
            }
        }

        try {
            $report = $backfill->run($apply, $activate);
        } catch (RuntimeException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }
        $this->line(json_encode($report, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

        return in_array($report['status'], ['ready', 'transferred', 'already_transferred', 'activated', 'already_active'], true)
            ? self::SUCCESS
            : self::FAILURE;
    }
}
