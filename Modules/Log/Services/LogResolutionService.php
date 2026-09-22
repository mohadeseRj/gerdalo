<?php

namespace Modules\Log\Services;

use Illuminate\Support\Collection;

/**
 * Resolves foreign-key IDs to display names for log change entries.
 * Uses one query per entity type for the whole page to avoid N+1.
 */
class LogResolutionService
{
    /**
     * Field name => [ model class, display column ] for FK fields we can resolve.
     *
     * @var array<string, array{0: class-string, 1: string}>
     */
    protected static array $fieldConfig = [
        'user_level_id' => [\Modules\Users\Models\UserLevel::class, 'name'],
        'counterparty_level_id' => [\Modules\Users\Models\UserLevel::class, 'name'],
    ];

    /**
     * Collect all IDs from meta.changes for resolvable fields across the given log entries.
     *
     * @return array<string, array<int, true>> field => id set (assoc with true for uniqueness)
     */
    public function collectIdsFromLogs(Collection $logEntries): array
    {
        $byField = [];
        foreach ($logEntries as $log) {
            $changes = $log->meta['changes'] ?? [];
            if (! is_array($changes)) {
                continue;
            }
            foreach ($changes as $c) {
                $field = $c['field'] ?? null;
                if (! $field || ! isset(self::$fieldConfig[$field])) {
                    continue;
                }
                foreach (['from', 'to'] as $key) {
                    $value = $c[$key] ?? null;
                    if ($value === null || $value === '') {
                        continue;
                    }
                    $ids = is_array($value) ? $value : [$value];
                    foreach ($ids as $id) {
                        if (is_numeric($id) && (int) $id > 0) {
                            $byField[$field][(int) $id] = true;
                        }
                    }
                }
            }
        }
        return $byField;
    }

    /**
     * Load display names for the collected IDs and return maps: field => [ id => name ].
     *
     * @param  array<string, array<int, true>>  $idCollections  From collectIdsFromLogs
     * @return array<string, array<int, string>>
     */
    public function loadMaps(array $idCollections): array
    {
        $maps = [];
        $byModel = [];
        foreach ($idCollections as $field => $idSet) {
            $ids = array_keys($idSet);
            if ($ids === []) {
                continue;
            }
            [$modelClass, $column] = self::$fieldConfig[$field];
            $key = $modelClass . '::' . $column;
            if (! isset($byModel[$key])) {
                $byModel[$key] = ['model' => $modelClass, 'column' => $column, 'fields' => [], 'ids' => []];
            }
            $byModel[$key]['fields'][] = $field;
            $byModel[$key]['ids'] = array_unique(array_merge($byModel[$key]['ids'], $ids));
        }

        foreach ($byModel as $key => $config) {
            $modelClass = $config['model'];
            $column = $config['column'];
            $ids = $config['ids'];
            if ($ids === []) {
                continue;
            }
            $rows = $modelClass::whereIn('id', $ids)->get([$column, 'id']);
            $idToName = $rows->pluck($column, 'id')->map(fn ($v) => (string) $v)->all();
            foreach ($config['fields'] as $field) {
                $maps[$field] = $idToName;
            }
        }

        return $maps;
    }

    /**
     * Build resolution maps for the given log entries (one query per entity type).
     *
     * @return array<string, array<int, string>>
     */
    public function getResolutionMaps(Collection $logEntries): array
    {
        $idCollections = $this->collectIdsFromLogs($logEntries);
        return $this->loadMaps($idCollections);
    }

    public static function isResolvableField(string $field): bool
    {
        return isset(self::$fieldConfig[$field]);
    }
}
