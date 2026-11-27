<?php
// Local GET profiler. Does not clear shared caches or seed/migrate catalog data.
// Existing application telemetry may write its normal request logs.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (! $app->environment('local') || ! in_array(config('database.connections.mysql.host'), ['127.0.0.1', 'localhost'], true)) {
    throw new RuntimeException('Local loopback database only');
}
$queries = [];
Illuminate\Support\Facades\DB::listen(function ($event) use (&$queries) {
    $queries[] = ['sql' => $event->sql, 'bindings' => $event->bindings, 'ms' => $event->time];
});
for ($i = 0; $i < 6; $i++) {
    $queries = [];
    $request = Illuminate\Http\Request::create('/api/v1/products', 'GET', [], [], [], ['HTTP_ACCEPT' => 'application/json']);
    $start = hrtime(true);
    $response = $kernel->handle($request);
    $elapsed = (hrtime(true) - $start) / 1e6;
    $captured = $queries;
    echo json_encode(['run' => $i, 'state' => $i === 0 ? 'fresh PHP application' : 'warm application', 'status' => $response->getStatusCode(), 'ms' => $elapsed, 'queries' => count($captured), 'sql_ms' => array_sum(array_column($captured, 'ms')), 'rows' => count(json_decode($response->getContent(), true)['data'] ?? [])]).PHP_EOL;
    if ($i === 0) {
        foreach ($captured as $query) {
            if (str_starts_with(strtolower($query['sql']), 'select')) {
                echo json_encode(['sql' => $query['sql'], 'explain' => Illuminate\Support\Facades\DB::select('EXPLAIN '.$query['sql'], $query['bindings'])]).PHP_EOL;
            }
        }
        foreach (['products', 'product_models', 'catalog_variants', 'catalog_categories'] as $table) {
            echo json_encode(['table' => $table, 'indexes' => Illuminate\Support\Facades\DB::select('SHOW INDEX FROM '.$table)]).PHP_EOL;
        }
    }
    $queries = [];
    $start = hrtime(true);
    $kernel->terminate($request, $response);
    echo json_encode(['run' => $i, 'termination_ms' => (hrtime(true) - $start) / 1e6, 'termination_queries' => count($queries), 'termination_sql_ms' => array_sum(array_column($queries, 'ms'))]).PHP_EOL;
}
