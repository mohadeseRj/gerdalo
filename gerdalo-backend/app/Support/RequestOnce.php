<?php

namespace App\Support;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * One press of a button counts once (F-329). The page sends the same `request_id` for a press and
 * its repeats; a repeat waits for the first one and gets its answer. A refused request is not kept.
 */
final class RequestOnce
{
    public static function run(Request $request, Closure $action): array
    {
        $id = $request->validate(['request_id' => 'sometimes|uuid'])['request_id'] ?? null;
        if (!$id) return $action();
        $key = 'once:'.$request->user()->id.':'.sha1($request->path().':'.$id);

        return Cache::lock("$key:lock", 30)->block(15, function () use ($key, $action) {
            if (($done = Cache::get($key)) !== null) return $done;
            $result = $action();
            Cache::put($key, $result, 600);

            return $result;
        });
    }
}
