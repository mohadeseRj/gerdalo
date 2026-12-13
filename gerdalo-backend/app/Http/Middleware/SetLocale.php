<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;

class SetLocale
{
    public function handle(Request $request, Closure $next)
    {
        $supported = config('app.supported_locales', ['en']);
        $fallback  = config('app.fallback_locale', 'en');

        $lang = $request->route('lang');

        // If no language is provided, use fallback
        if (empty($lang)) {
            App::setLocale($fallback);

            return $next($request);
        }

        // If language is not supported, return 404
        if (! in_array($lang, $supported, true)) {
            abort(404);
        }

        App::setLocale($lang);

        // Remove lang from route parameters so controllers don't receive it
        if ($request->route()) {
            $request->route()->forgetParameter('lang');
        }

        return $next($request);
    }
}
