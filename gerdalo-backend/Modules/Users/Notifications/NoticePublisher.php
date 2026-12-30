<?php

namespace Modules\Users\Notifications;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Users\Models\User;

final class NoticePublisher
{
    public static function sections(User $user): array
    {
        return array_values(array_filter(array_keys(\Modules\Auth\Support\PanelPermissions::SECTIONS),
            fn ($section) => $user->can("panel.$section.view")));
    }

    public static function review(User $owner, string $event, string $state): void
    {
        $status = $state === 'approved' ? ['fa' => 'تأیید شد', 'en' => 'approved'] : ['fa' => 'رد شد', 'en' => 'rejected'];
        self::publish($owner, $event, compact('status'));
    }

    public static function admins(string $event, array $values = []): void
    {
        $section = NoticeCatalog::templates()[$event]['section'];
        foreach (User::admins()->where('is_active', true)->get() as $user) {
            if ($user->can("panel.$section.view")) self::publish($user, $event, $values);
        }
    }

    public static function publish(User $user, string $event, array $values = []): ?string
    {
        $template = NoticeCatalog::templates()[$event];
        $section = $template['section'];
        $group = $template['group'];
        if (!$user->is_active || $user->isAdmin() !== ($group === 'admin')
            || ($group === 'admin' && !$user->can("panel.$section.view"))) return null;

        return DB::transaction(function () use ($user, $event, $values, $template, $section, $group) {
            $day = $event === 'daily_sales' ? now('Asia/Tehran')->toDateString() : null;
            $existing = null;
            if ($day) {
                User::lockForUpdate()->findOrFail($user->id);
                $existing = $user->notifications()->where('sales_day', $day)->first();
                $previous = $existing?->data['totals'] ?? [];
                $values = ['count' => ($previous['count'] ?? 0) + ($values['count'] ?? 1), 'amount' => ($previous['amount'] ?? 0) + $values['amount']];
            }
            $values += ['name' => $user->first_name ?? ''];
            $body = $template['body'];
            $path = $template['path'];
            if ($event === 'restock') {
                // Callers that only know the display values still get a working link.
                $values += ['slug' => $values['product'] ?? null, 'color_key' => $values['color'] ?? null, 'size_key' => $values['size'] ?? null];
                if ($values['raw'] ?? false) {
                    if (isset($values['variant'])) $path .= '&variant='.(int) $values['variant'];
                }
                // Products without sizes and buyers without a name must not leave gaps in the sentence.
                if (blank(is_array($values['size'] ?? null) ? $values['size']['fa'] : ($values['size'] ?? null))) {
                    $body = ['fa' => str_replace(' و سایز {size}', '', $body['fa']), 'en' => str_replace(', size {size},', ',', $body['en'])];
                    $path = str_replace('&size={size_key}', '', $path);
                }
                if (blank($values['name'])) $body = preg_replace('/^\{name\}[،,]\s*/u', '', $body);
            }
            // An admin notice that names no order opens the list instead.
            if ($group === 'admin' && !isset($values['order'])) $path = str_replace('{order}/', '', $path);
            $paths = ['fa' => $path, 'en' => $path];
            foreach (NoticeCatalog::placeholders($body['fa'].' '.$path) as $token) {
                $key = trim($token, '{}');
                if (!isset($values[$key])) throw new \InvalidArgumentException("Missing $key");
                foreach (['fa', 'en'] as $lang) {
                    $value = (string) (is_array($values[$key]) ? $values[$key][$lang] : $values[$key]);
                    $body[$lang] = str_replace($token, self::shown($key, $value, $lang), $body[$lang]);
                    $paths[$lang] = str_replace($token, rawurlencode($value), $paths[$lang]);
                }
            }
            $data = ['kind' => $event, 'title' => $template['title'], 'body' => $body, 'message' => $body['fa'], 'path' => $paths['fa']];
            if ($paths['en'] !== $paths['fa']) $data['paths'] = $paths;
            if ($day) $data['totals'] = $values;
            if ($existing) {
                $existing->update(['data' => $data, 'read_at' => null]);
                return;
            }
            $id = (string) Str::uuid();
            $user->notifications()->create(['id' => $id, 'type' => MarketplaceNotice::TYPE, 'data' => $data]);
            DB::table('notifications')->where('id', $id)->update([
                'notice_group' => $group, 'notice_section' => $section, 'sales_day' => $day,
            ]);
            if ($template['channel'] === 'site') return $id;
            DB::table('notice_deliveries')->insert([
                'notice_id' => $id, 'section' => $section, 'channel' => $template['channel'],
                'status' => 'pending', 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::afterCommit(fn () => NoticeDelivery::attempt($id));
            return $id;
        }, 3);
    }

    /** Numbers read in the digits of the language; names and reasons stay as they were written. */
    private static function shown(string $key, string $value, string $lang): string
    {
        if ($key === 'amount' && ctype_digit($value)) $value = number_format((int) $value);
        if ($lang !== 'fa' || !preg_match('/^\d[\d,]*$/', $value)) return $value;

        return str_replace(range(0, 9), ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'], $value);
    }
}
