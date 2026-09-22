<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

class MakeModule extends Command
{
    protected $signature = 'make:module {name} {--no-register : Skip auto-registering the service provider}';
    protected $description = 'Create a module using Laravel-style feature folders with API versioning';

    public function handle(): int
    {
        $name = $this->studly($this->argument('name'));
        $base = base_path("Modules/Dashboard/{$name}");

        if (File::exists($base)) {
            $this->error("Module {$name} already exists.");
            return self::FAILURE;
        }

        $this->info("Creating module: {$name}");

        // Create folder structure
        $this->createFolders($base);

        // Create files
        $this->createRouteFile($base, $name);
        $this->createServiceProvider($base, $name);
        $this->createSampleController($base, $name);
        $this->createSampleRepository($base, $name);
        $this->createSampleRequest($base, $name);

        // Auto-register service provider
        if (!$this->option('no-register')) {
            $this->registerServiceProvider($name);
        }

        $this->newLine();
        $this->info("✓ Module {$name} created successfully at: {$base}");

        if (!$this->option('no-register')) {
            $this->info("✓ Service provider registered in bootstrap/providers.php");
        }

        $this->newLine();
        $this->comment("Next steps:");
        $this->line("  1. Define your routes in: Modules/Dashboard/{$name}/Routes/{$name}_routes.php");
        $this->line("  2. Implement your controller logic in: Modules/Dashboard/{$name}/Http/Controllers/Api/V1/{$name}Controller.php");
        $this->line("  3. Add business logic to: Modules/Dashboard/{$name}/Repositories/{$name}Repo.php");

        return self::SUCCESS;
    }

    private function createFolders(string $base): void
    {
        $folders = [
            'Commands',
            'Databases/Migrations',
            'Databases/Seeders',
            'Http/Controllers/Api/V1',
            'Http/Requests',
            'Models',
            'Policies',
            'Providers',
            'QueryFilters',
            'Repositories',
            'Resources',
            'Response',
            'Routes',
            'Tests',
        ];

        foreach ($folders as $folder) {
            File::makeDirectory("{$base}/{$folder}", 0755, true);
        }
    }

    private function createRouteFile(string $base, string $name): void
    {
        File::put(
            "{$base}/Routes/{$name}_routes.php",
            $this->routeStub($name)
        );
    }

    private function createServiceProvider(string $base, string $name): void
    {
        File::put(
            "{$base}/Providers/{$name}ServiceProvider.php",
            $this->providerStub($name)
        );
    }

    private function createSampleController(string $base, string $name): void
    {
        File::put(
            "{$base}/Http/Controllers/Api/V1/{$name}Controller.php",
            $this->controllerStub($name)
        );
    }

    private function createSampleRepository(string $base, string $name): void
    {
        File::put(
            "{$base}/Repositories/{$name}Repo.php",
            $this->repositoryStub($name)
        );
    }

    private function createSampleRequest(string $base, string $name): void
    {
        File::put(
            "{$base}/Http/Requests/{$name}Request.php",
            $this->requestStub($name)
        );
    }

    private function registerServiceProvider(string $name): void
    {
        $providersFile = base_path('bootstrap/providers.php');

        if (!File::exists($providersFile)) {
            $this->warn("bootstrap/providers.php not found. Skipping auto-registration.");
            return;
        }

        $content = File::get($providersFile);
        $providerClass = "Modules\\Dashboard\\{$name}\\Providers\\{$name}ServiceProvider::class";

        // Check if already registered
        if (str_contains($content, $providerClass)) {
            $this->warn("Service provider already registered.");
            return;
        }

        // Add the provider before the closing bracket
        $content = preg_replace(
            '/(\];)\s*$/',
            "    {$providerClass},\n$1",
            $content
        );

        File::put($providersFile, $content);
    }

    private function routeStub(string $name): string
    {
        $slug = strtolower($name);
        $controller = "{$name}Controller";

        return <<<PHP
<?php

use Illuminate\\Support\\Facades\\Route;
use Modules\\Dashboard\\{$name}\\Http\\Controllers\\Api\\V1\\{$controller};

/**
 * {$name} Module Routes
 * 
 * Pattern: /api/{lang}/v1/{$slug}
 * Middleware: set-locale, api
 */

Route::group([
    'prefix' => 'api/{lang}/v1/{$slug}',
    'middleware' => ['set-locale', 'api'],
], function () {
    
    // Example routes - uncomment and modify as needed
    // Route::get('/', [{$controller}::class, 'index']);
    // Route::post('/', [{$controller}::class, 'store']);
    // Route::get('/{id}', [{$controller}::class, 'show']);
    // Route::put('/{id}', [{$controller}::class, 'update']);
    // Route::delete('/{id}', [{$controller}::class, 'destroy']);
    
});

PHP;
    }

    private function providerStub(string $name): string
    {
        return <<<PHP
<?php

namespace Modules\\Dashboard\\{$name}\\Providers;

use Illuminate\\Support\\ServiceProvider;

class {$name}ServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Bind interfaces here (Repositories, Services, etc.)
        // Example:
        // \$this->app->bind(
        //     \\Modules\\Dashboard\\{$name}\\Repositories\\{$name}RepositoryInterface::class,
        //     \\Modules\\Dashboard\\{$name}\\Repositories\\{$name}Repo::class
        // );
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Load routes
        \$this->loadRoutesFrom(__DIR__ . '/../Routes/{$name}_routes.php');

        // Load migrations
        \$this->loadMigrationsFrom(__DIR__ . '/../Databases/Migrations');

        // Note: Config file is optional. Uncomment if you need module-specific config:
        // \$this->mergeConfigFrom(__DIR__ . '/../Config/{$name}.php', '{$name}');
    }
}

PHP;
    }

    private function controllerStub(string $name): string
    {
        $repo = "{$name}Repo";

        return <<<PHP
<?php

namespace Modules\\Dashboard\\{$name}\\Http\\Controllers\\Api\\V1;

use App\\Http\\Controllers\\Controller;
use Illuminate\\Http\\JsonResponse;
use Modules\\Dashboard\\{$name}\\Http\\Requests\\{$name}Request;
use Modules\\Dashboard\\{$name}\\Repositories\\{$repo};

class {$name}Controller extends Controller
{
    /**
     * Example index method
     */
    public function index({$repo} \$repo): JsonResponse
    {
        \$data = \$repo->getAll();
        
        return response()->json([
            'success' => true,
            'data' => \$data,
        ]);
    }

    /**
     * Example store method
     */
    public function store({$name}Request \$request, {$repo} \$repo): JsonResponse
    {
        \$data = \$repo->create(\$request->validated());
        
        return response()->json([
            'success' => true,
            'message' => '{$name} created successfully',
            'data' => \$data,
        ], 201);
    }

    /**
     * Example show method
     */
    public function show(int \$id, {$repo} \$repo): JsonResponse
    {
        \$data = \$repo->findById(\$id);
        
        if (!\$data) {
            return response()->json([
                'success' => false,
                'message' => '{$name} not found',
            ], 404);
        }
        
        return response()->json([
            'success' => true,
            'data' => \$data,
        ]);
    }
}

PHP;
    }

    private function repositoryStub(string $name): string
    {
        return <<<PHP
<?php

namespace Modules\\Dashboard\\{$name}\\Repositories;

/**
 * {$name} Repository
 * 
 * Handle all business logic and data operations for {$name} module
 */
class {$name}Repo
{
    /**
     * Get all records
     */
    public function getAll(): array
    {
        // TODO: Implement your logic here
        // Example: return {$name}::all();
        
        return [
            ['id' => 1, 'name' => 'Sample {$name}'],
        ];
    }

    /**
     * Create a new record
     */
    public function create(array \$data): array
    {
        // TODO: Implement your logic here
        // Example: return {$name}::create(\$data);
        
        return \$data;
    }

    /**
     * Find a record by ID
     */
    public function findById(int \$id): ?array
    {
        // TODO: Implement your logic here
        // Example: return {$name}::find(\$id);
        
        return ['id' => \$id, 'name' => 'Sample {$name}'];
    }

    /**
     * Update a record
     */
    public function update(int \$id, array \$data): bool
    {
        // TODO: Implement your logic here
        // Example: return {$name}::where('id', \$id)->update(\$data);
        
        return true;
    }

    /**
     * Delete a record
     */
    public function delete(int \$id): bool
    {
        // TODO: Implement your logic here
        // Example: return {$name}::destroy(\$id);
        
        return true;
    }
}

PHP;
    }

    private function requestStub(string $name): string
    {
        return <<<PHP
<?php

namespace Modules\\Dashboard\\{$name}\\Http\\Requests;

use Illuminate\\Foundation\\Http\\FormRequest;

class {$name}Request extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true; // TODO: Implement authorization logic
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            // TODO: Add your validation rules here
            // Example:
            // 'name' => 'required|string|max:255',
            // 'email' => 'required|email|unique:users,email',
        ];
    }

    /**
     * Get custom messages for validator errors.
     */
    public function messages(): array
    {
        return [
            // TODO: Add custom error messages here
            // Example:
            // 'name.required' => 'The name field is required.',
        ];
    }
}

PHP;
    }

    private function studly(string $value): string
    {
        $value = str_replace(['-', '_'], ' ', $value);
        $value = ucwords($value);
        return str_replace(' ', '', $value);
    }
}
