<?php

namespace App\Http\Controllers;

use App\Services\MarketplaceSettings;
use App\Support\InputText;
use Brick\Math\BigDecimal;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Log\Models\LogEntry;
use Modules\Log\Services\LogService;

final class MarketplaceSettingsController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return $this->panelData(MarketplaceSettings::read() + [
            'defaults' => MarketplaceSettings::DEFAULTS,
            'editable' => $request->user()->can('settings.update'),
            'history' => $request->user()->can('logs.view'),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function history(): JsonResponse
    {
        $rows = LogEntry::where('action', 'settings.updated')->latest('id')->paginate(20);

        return response()->json($rows->through(fn ($row) => [
            'id' => $row->id,
            'actor' => $row->actor_name,
            'time' => $row->created_at->toIso8601String(),
            'changes' => $row->meta['changes'],
        ]))->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, LogService $log): JsonResponse
    {
        $data = $request->validate([
            'version' => 'required|integer',
            'values' => 'required|array:'.implode(',', array_keys(MarketplaceSettings::DEFAULTS)),
        ]);
        DB::transaction(function () use ($request, $data, $log) {
            $old = MarketplaceSettings::read(true);
            abort_if($old['version'] !== (int) $data['version'], 409);
            $values = $this->validateValues($data['values'] + ['design_review_days' => $old['values']['design_review_days']]);
            $changes = $log->buildChangesMeta($old['values'], $values);
            if (!$changes) {
                return;
            }
            DB::table('marketplace_settings')->where('id', 1)->update([
                'values' => json_encode($values, JSON_THROW_ON_ERROR),
                'version' => $old['version'] + 1,
            ]);
            LogService::audit($request->user(), 'settings', 'settings.updated', ['changes' => $changes]);
        });

        return $this->show($request);
    }

    private function validateValues(array $values): array
    {
        $rules = [
            'design_review_days' => 'required|integer|between:1,365',
            'cancellation_type' => 'required|in:fixed,percent',
            'weekly_days_off' => 'present|array|list|max:6',
            'weekly_days_off.*' => 'required|integer|between:1,7|distinct',
            'holidays' => 'present|array|list',
            'holidays.*' => 'required|date_format:Y-m-d|distinct',
            'collection_limit' => 'required|integer|between:1,1000',
        ];
        // Also set from the collections screen; a form that does not know it keeps the default.
        $values += array_intersect_key(MarketplaceSettings::read()['values'], ['collection_limit' => 0, 'low_stock' => 0]);
        foreach (MarketplaceSettings::DEFAULTS as $field => $default) {
            if (str_starts_with($field, 'otp_') && !array_key_exists($field, $values)) {
                $values[$field] = $default;
            }
            if (str_starts_with($field, 'otp_messages_')) {
                $rules[$field] = 'present|array:invalidPhone,sendFailed,invalidCode,expired,tooManyAttempts,blocked,network,designerError';
                $rules["$field.*"] = 'nullable|string|max:300';
                continue;
            }
            if (str_starts_with($field, 'otp_')) {
                $rules[$field] = $field === 'otp_length' ? 'required|integer|between:4,10' : 'required|integer|between:1,86400';
            }
            $value = $values[$field] ?? null;
            if (is_float($value)) {
                throw ValidationException::withMessages([$field => 'مقدار اعشاری را به صورت رشته بفرستید.']);
            }
            if (is_string($value)) {
                $value = InputText::number($value);
                $values[$field] = $value === '' ? null : $value;
            }
            if (in_array($field, ['holidays', 'weekly_days_off'], true) && is_array($value)) {
                $values[$field] = array_map(InputText::normalizeDigits(...), $value);
            }
            if (isset($rules[$field])) {
                continue;
            }
            $required = $default === null ? 'present|nullable' : 'required';
            $decimal = is_string($default) || in_array($field, ['tax_rate', 'gateway_rate', 'stop_share_percent', 'stop_multiplier'])
                || ($field === 'cancellation_amount' && ($values['cancellation_type'] ?? '') === 'percent');
            $rules[$field] = $decimal
                ? [...explode('|', $required), 'regex:/\A[0-9]+(?:\.[0-9]+)?\z/', 'max:64']
                : "$required|integer|min:0|max:9007199254740991";
        }
        $values = validator($values, $rules)->validate();
        foreach ($values as $key => $value) {
            if ($value !== null && str_contains(implode('|', (array) $rules[$key]), 'integer')) {
                $values[$key] = (int) $value;
            } elseif ($value !== null && is_array($rules[$key])) {
                $values[$key] = (string) $value;
            }
        }
        foreach (['production', 'designer'] as $name) {
            if (BigDecimal::of($values[$name.'_min'])->isGreaterThan($values[$name.'_max'])) {
                throw ValidationException::withMessages([$name.'_max' => 'حداکثر باید برابر یا بیشتر از حداقل باشد.']);
            }
        }
        if ($values['warning_ppi'] < $values['minimum_ppi']) {
            throw ValidationException::withMessages(['warning_ppi' => 'آستانهٔ هشدار باید دست‌کم برابر حداقل باشد.']);
        }
        if ($values['cancellation_type'] === 'percent' && BigDecimal::of($values['cancellation_amount'])->isGreaterThan(100)) {
            throw ValidationException::withMessages(['cancellation_amount' => 'درصد باید بین صفر و ۱۰۰ باشد.']);
        }
        if ($values['stop_share_percent'] !== null && BigDecimal::of($values['stop_share_percent'])->isGreaterThan(100)) {
            throw ValidationException::withMessages(['stop_share_percent' => 'درصد باید بین صفر و ۱۰۰ باشد.']);
        }
        $values['weekly_days_off'] = array_map('intval', $values['weekly_days_off']);
        sort($values['weekly_days_off']);
        sort($values['holidays']);

        return $values;
    }
}
