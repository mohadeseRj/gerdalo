<?php

namespace Modules\Catalog\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Log\Services\LogService;

/** Active languages, the default one and their order (F-420). The languages themselves ship with the site. */
final class LanguageSettingsController
{
    public function show(Request $request): JsonResponse
    {
        return response()->json($this->current() + ['editable' => $request->user()->can('settings.update')])
            ->header('Cache-Control', 'private, no-store');
    }

    public function save(Request $request): JsonResponse
    {
        $known = DB::table('languages')->pluck('code')->all();
        $data = $request->validate([
            'languages' => 'required|array|list|size:'.count($known),
            'languages.*.code' => ['required', 'distinct', Rule::in($known)],
            'languages.*.is_active' => 'required|boolean',
            'default' => ['required', Rule::in($known)],
        ]);
        $active = collect($data['languages'])->where('is_active', true)->pluck('code')->all();
        if (!in_array($data['default'], $active, true)) {
            throw ValidationException::withMessages(['default' => 'زبان پیش‌فرض باید فعال باشد.']);
        }
        DB::transaction(function () use ($request, $data, $active) {
            DB::table('language_settings')->where('id', 1)->lockForUpdate()->first();
            $old = $this->current();
            // The database refuses to switch off the default language: switch on, move the default, then switch off.
            foreach ($data['languages'] as $position => $row) {
                DB::table('languages')->where('code', $row['code'])->update(['position' => $position]);
            }
            DB::table('languages')->whereIn('code', $active)->update(['is_active' => true]);
            DB::table('language_settings')->where('id', 1)->update(['default_code' => $data['default']]);
            DB::table('languages')->whereNotIn('code', $active)->update(['is_active' => false]);
            LogService::audit($request->user(), 'settings', 'languages.updated', ['from' => $old, 'to' => $this->current()]);
        });

        return $this->show($request);
    }

    private function current(): array
    {
        return [
            'languages' => DB::table('languages')->orderBy('position')->orderBy('code')->get(['code', 'name', 'is_active'])
                ->map(fn ($row) => ['code' => $row->code, 'name' => $row->name, 'is_active' => (bool) $row->is_active])->all(),
            'default' => DB::table('language_settings')->where('id', 1)->value('default_code'),
        ];
    }
}
