"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Checkbox, FormControlLabel, FormGroup, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { PanelForm, PanelFormCard } from "@/components/panel/PanelForm";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import SalesStop from "@/components/website-dashboard/SalesStop";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatMarketplaceDate, normalizeNumber } from "@/lib/marketplace-format";

const endpoint = "/fa/v1/webmaster/settings";
const labels: Record<string, string> = {
  otp_length: "تعداد ارقام کد ورود",
  otp_lifetime: "اعتبار کد (ثانیه)",
  otp_resend: "فاصلهٔ ارسال برای هر شماره (ثانیه)",
  otp_attempts: "سقف خطای تأیید برای هر شماره",
  otp_send_ip: "سقف ارسال در دقیقه برای هر IP",
  otp_verify_ip: "سقف تأیید در دقیقه برای هر IP",
  otp_messages_fa: "پیام‌های ورود فارسی",
  otp_messages_en: "پیام‌های ورود انگلیسی",
  reservation_minutes: "مدت رزرو موجودی (دقیقه)",
  cancellation_type: "نوع هزینهٔ لغو",
  cancellation_amount: "هزینهٔ لغو",
  revision_days: "مهلت اصلاح طرح (روز)",
  delivery_days: "پرسش تحویل (روز پس از ارسال)",
  release_days: "آزاد شدن سهم طراح (روز پس از ارسال)",
  response_hours: "پاسخ طراح به کار اختصاصی (ساعت)",
  design_review_days: "زمان تقریبی پاسخ به درخواست طرح (روز کاری)",
  designer_min: "حداقل ضریب عادی طراح",
  designer_max: "حداکثر ضریب عادی طراح",
  production_min: "حداقل ضریب عادی تولید",
  production_max: "حداکثر ضریب عادی تولید",
  print_mb: "حداکثر حجم فایل چاپ (مگابایت)",
  minimum_ppi: "حداقل وضوح فایل چاپ (PPI)",
  warning_ppi: "هشدار وضوح فایل چاپ زیر این مقدار (PPI)",
  minimum_payout: "حداقل تسویه (تومان)",
  designer_fee: "هزینهٔ ثبت‌نام طراح (تومان)",
  tax_rate: "نرخ مالیات (درصد)",
  gateway_rate: "نرخ درگاه (درصد)",
  stop_share_percent: "توقف نظارتی · سهم طراح از فاکتور (درصد)",
  stop_bulk_count: "توقف نظارتی · تعداد خرید حجیم",
  stop_multiplier: "توقف نظارتی · ضریب",
  stop_days: "توقف نظارتی · روزهای توقف پس از مهلت عادی",
  weekly_days_off: "تعطیل هفتگی",
  holidays: "تعطیلات رسمی",
};

const weekdays = [
  [6, "شنبه"], [7, "یکشنبه"], [1, "دوشنبه"], [2, "سه‌شنبه"],
  [3, "چهارشنبه"], [4, "پنجشنبه"], [5, "جمعه"],
] as const;

const loginMessages = {
  invalidPhone: "شمارهٔ نامعتبر", sendFailed: "ارسال ناموفق", invalidCode: "کد اشتباه",
  expired: "کد منقضی", tooManyAttempts: "محدودیت تلاش", blocked: "حساب غیرفعال",
  network: "خطای ارتباط", designerError: "خطای فرم طراح",
};

type Value = string | number | null | string[] | number[] | Record<string, string>;
type Values = Record<string, Value>;
type Settings = { values: Values; defaults: Values; version: number; editable: boolean; history: boolean };
type History = {
  data: { id: number; actor: string; time: string; changes: { field: string; from: Value; to: Value }[] }[];
  last_page: number;
};

function display(value: Value) {
  if (value === null || value === "" || (Array.isArray(value) && !value.length)) return "خالی";
  if (Array.isArray(value)) return value.map(day => typeof day === "number"
    ? weekdays.find(([id]) => id === day)?.[1] : formatMarketplaceDate(day, "fa")).join("، ");
  if (typeof value === "object") return Object.values(value).join("، ") || "خالی";
  if (value === "fixed") return "ثابت";
  if (value === "percent") return "درصدی";
  if (typeof value === "number") return value.toLocaleString("fa");
  return value.replace(/[0-9]/g, digit => Number(digit).toLocaleString("fa")).replace(".", "٫");
}

function ChangeHistory({ version }: { version: number }) {
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setHistory(undefined);
    setError(undefined);
    apiClient<History>(endpoint + "/history?page=" + page, { signal: controller.signal, requiresAuth: true })
      .then(setHistory).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [page, retry, version]);
  return <PanelFormCard>
    <Stack spacing={2}>
      <Typography variant="h6">سابقهٔ تغییرات تنظیمات</Typography>
      {!history ? <PanelSectionState error={error} retry={() => setRetry(retry + 1)} /> :
        history.data.length === 0 ? <Typography>تغییری ثبت نشده است.</Typography> :
        history.data.map(row => <Stack key={row.id} spacing={1}>
          <Typography fontWeight="bold">{row.actor} · {formatMarketplaceDate(row.time, "fa", true)}</Typography>
          {row.changes.map(change => <Typography key={change.field} sx={{ overflowWrap: "anywhere" }}>
            {labels[change.field]} · قبلی {display(change.from)} · تازه {display(change.to)}
          </Typography>)}
        </Stack>)}
      {history && history.last_page > 1 && <Stack direction="row">
        <Button disabled={page === 1} onClick={() => setPage(page - 1)}>قبلی</Button>
        <Button disabled={page === history.last_page} onClick={() => setPage(page + 1)}>بعدی</Button>
      </Stack>}
    </Stack>
  </PanelFormCard>;
}

export default function MarketplaceSettings() {
  const [settings, setSettings] = useState<Settings>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<{ data: Settings }>(endpoint, { requiresAuth: true, signal: controller.signal })
      .then(result => setSettings(result.data)).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  if (!settings) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;
  const { values, defaults, editable } = settings;
  const disabled = !editable || busy;
  function change(field: string, value: Value) {
    setSettings(current => current && { ...current, values: { ...current.values, [field]: value } });
    setMessage("");
    setErrors({});
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editable || !settings) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await apiClient<{ data: Settings }>(endpoint, {
        method: "PUT", requiresAuth: true, body: JSON.stringify({ version: settings.version, values }),
      });
      setSettings(result.data);
      setMessage("تنظیمات ذخیره شد.");
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors ?? {});
      setMessage(error instanceof ApiError && error.status === 0 ? "اتصال اینترنت قطع شده است." :
        error instanceof ApiError && error.status === 409 ? "تنظیمات تغییر کرده است. صفحه را دوباره بارگذاری کنید." :
        "ذخیره انجام نشد. مقدارها را بررسی کنید.");
    } finally {
      setBusy(false);
    }
  }

  const holidays = values.holidays as string[];
  const weekly = values.weekly_days_off as number[];
  return <Stack spacing={3}>
    <SalesStop />
    <PanelForm onSubmit={save} busy={busy}>
      <PanelFormCard>
        <Typography sx={{ mb: 2 }}>مقدارهای خالی را پیش از شروع وارد کنید. تغییر تنظیمات روی سفارش‌های پرداخت‌شده اثر ندارد.</Typography>
        <Stack sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } }}>
          {Object.keys(labels).filter(key => key !== "holidays" && key !== "weekly_days_off" && !key.startsWith("otp_messages_")).map(key => {
            const type = key === "cancellation_type";
            const unit = key === "cancellation_amount" ? values.cancellation_type === "fixed" ? " (تومان)" : " (درصد)" : "";
            const problem = errors[key] ?? errors["values." + key];
            return <TextField key={key} label={labels[key] + unit} select={type} disabled={disabled}
              value={values[key] ?? ""} placeholder="خالی" error={!!problem}
              helperText={problem?.[0] ?? "مقدار اولیه " + display(defaults[key])}
              onChange={event => change(key, type ? event.target.value : normalizeNumber(event.target.value))}>
              {type && [<MenuItem key="fixed" value="fixed">ثابت</MenuItem>, <MenuItem key="percent" value="percent">درصدی</MenuItem>]}
            </TextField>;
          })}
        </Stack>
      </PanelFormCard>
      {["otp_messages_fa", "otp_messages_en"].map(key => {
        const messages = values[key] as Record<string, string>;
        return <PanelFormCard key={key}>
          <Stack spacing={2}>
            <Typography variant="h6">{labels[key]}</Typography>
            {Object.entries(loginMessages).map(([field, label]) => (
              <TextField key={field} label={label} disabled={disabled} value={messages[field] ?? ""}
                error={!!errors[key + "." + field]} helperText={errors[key + "." + field]?.[0]}
                onChange={event => change(key, { ...messages, [field]: event.target.value })} />
            ))}
          </Stack>
        </PanelFormCard>;
      })}
      <PanelFormCard>
        <Stack spacing={1}>
          <Typography variant="h6">تعطیل هفتگی</Typography>
          <Typography>مقدار اولیه جمعه است. دست‌کم یک روز کاری در هفته انتخاب کنید.</Typography>
          <FormGroup row>
            {weekdays.map(([day, label]) => <FormControlLabel key={day} label={label}
              control={<Checkbox checked={weekly.includes(day)} disabled={disabled || (weekly.length === 6 && !weekly.includes(day))}
                onChange={event => change("weekly_days_off", event.target.checked
                  ? [...weekly, day] : weekly.filter(value => value !== day))} />} />)}
          </FormGroup>
          <Typography variant="h6">تعطیلات رسمی</Typography>
          <Typography>مقدار اولیه خالی است. این روزها در شمارش روزهای کاری حساب نمی‌شوند.</Typography>
          {holidays.map(date => <Stack key={date} direction="row" alignItems="center">
            {formatMarketplaceDate(date, "fa")}
            <Button disabled={disabled} onClick={() => change("holidays", holidays.filter(day => day !== date))}>حذف</Button>
          </Stack>)}
          <TextField type="date" disabled={disabled} label="افزودن تعطیلی (میلادی)" value=""
            slotProps={{ inputLabel: { shrink: true } }}
            onChange={event => { if (event.target.value && !holidays.includes(event.target.value)) change("holidays", [...holidays, event.target.value]); }} />
        </Stack>
      </PanelFormCard>
      {message && <Alert severity={message === "تنظیمات ذخیره شد." ? "success" : "error"}>{message}</Alert>}
      {editable && <Button type="submit" variant="contained" disabled={busy}>ذخیرهٔ تنظیمات</Button>}
    </PanelForm>
    {settings.history && <ChangeHistory key={settings.version} version={settings.version} />}
  </Stack>;
}
