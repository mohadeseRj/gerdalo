"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Checkbox, FormControlLabel, FormGroup, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { PanelForm, PanelFormCard } from "@/components/panel/PanelForm";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import SalesStop from "@/components/website-dashboard/SalesStop";
import { apiClient, ApiError } from "@/lib/api-client";
import { formatMarketplaceDate, normalizeNumber } from "@/lib/marketplace-format";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const endpoint = "/fa/v1/webmaster/settings";
const labels: Record<string, string> = {
  otp_length: panelMessages.marketplaceSettings.otp_length,
  otp_lifetime: panelMessages.marketplaceSettings.otp_lifetime,
  otp_resend: panelMessages.marketplaceSettings.otp_resend,
  otp_attempts: panelMessages.marketplaceSettings.otp_attempts,
  otp_send_ip: panelMessages.marketplaceSettings.otp_send_ip,
  otp_verify_ip: panelMessages.marketplaceSettings.otp_verify_ip,
  otp_messages_fa: panelMessages.marketplaceSettings.otp_messages_fa,
  otp_messages_en: panelMessages.marketplaceSettings.otp_messages_en,
  reservation_minutes: panelMessages.marketplaceSettings.reservation_minutes,
  cancellation_type: panelMessages.marketplaceSettings.cancellation_type,
  cancellation_amount: panelMessages.marketplaceSettings.cancellation_amount,
  revision_days: panelMessages.marketplaceSettings.revision_days,
  delivery_days: panelMessages.marketplaceSettings.delivery_days,
  release_days: panelMessages.marketplaceSettings.release_days,
  response_hours: panelMessages.marketplaceSettings.response_hours,
  design_review_days: panelMessages.marketplaceSettings.design_review_days,
  designer_min: panelMessages.marketplaceSettings.designer_min,
  designer_max: panelMessages.marketplaceSettings.designer_max,
  production_min: panelMessages.marketplaceSettings.production_min,
  production_max: panelMessages.marketplaceSettings.production_max,
  print_mb: panelMessages.marketplaceSettings.print_mb,
  minimum_ppi: panelMessages.marketplaceSettings.minimum_ppi,
  warning_ppi: panelMessages.marketplaceSettings.warning_ppi,
  minimum_payout: panelMessages.marketplaceSettings.minimum_payout,
  designer_fee: panelMessages.marketplaceSettings.designer_fee,
  tax_rate: panelMessages.marketplaceSettings.tax_rate,
  gateway_rate: panelMessages.marketplaceSettings.gateway_rate,
  stop_share_percent: panelMessages.marketplaceSettings.stop_share_percent,
  stop_bulk_count: panelMessages.marketplaceSettings.stop_bulk_count,
  stop_multiplier: panelMessages.marketplaceSettings.stop_multiplier,
  stop_days: panelMessages.marketplaceSettings.stop_days,
  low_stock: panelMessages.marketplaceSettings.low_stock,
  weekly_days_off: panelMessages.marketplaceSettings.weekly_days_off,
  holidays: panelMessages.marketplaceSettings.holidays,
};

// What each value does, shown under its field (F-419).
const hints: Record<string, string> = {
  otp_length: panelMessages.marketplaceSettings.otp_length2,
  otp_lifetime: panelMessages.marketplaceSettings.otp_lifetime2,
  otp_resend: panelMessages.marketplaceSettings.otp_resend2,
  otp_attempts: panelMessages.marketplaceSettings.otp_attempts2,
  otp_send_ip: panelMessages.marketplaceSettings.otp_send_ip2,
  otp_verify_ip: panelMessages.marketplaceSettings.otp_verify_ip2,
  reservation_minutes: panelMessages.marketplaceSettings.reservation_minutes2,
  cancellation_type: panelMessages.marketplaceSettings.cancellation_type2,
  cancellation_amount: panelMessages.marketplaceSettings.cancellation_amount2,
  revision_days: panelMessages.marketplaceSettings.revision_days2,
  delivery_days: panelMessages.marketplaceSettings.delivery_days2,
  release_days: panelMessages.marketplaceSettings.release_days2,
  response_hours: panelMessages.marketplaceSettings.response_hours2,
  design_review_days: panelMessages.marketplaceSettings.design_review_days2,
  designer_min: panelMessages.marketplaceSettings.designer_min2,
  designer_max: panelMessages.marketplaceSettings.designer_max2,
  production_min: panelMessages.marketplaceSettings.production_min2,
  production_max: panelMessages.marketplaceSettings.production_max2,
  print_mb: panelMessages.marketplaceSettings.print_mb2,
  minimum_ppi: panelMessages.marketplaceSettings.minimum_ppi2,
  warning_ppi: panelMessages.marketplaceSettings.warning_ppi2,
  minimum_payout: panelMessages.marketplaceSettings.minimum_payout2,
  designer_fee: panelMessages.marketplaceSettings.designer_fee2,
  tax_rate: panelMessages.marketplaceSettings.tax_rate2,
  gateway_rate: panelMessages.marketplaceSettings.gateway_rate2,
  stop_share_percent: panelMessages.marketplaceSettings.stop_share_percent2,
  stop_bulk_count: panelMessages.marketplaceSettings.stop_bulk_count2,
  stop_multiplier: panelMessages.marketplaceSettings.stop_multiplier2,
  stop_days: panelMessages.marketplaceSettings.stop_days2,
  low_stock: panelMessages.marketplaceSettings.low_stock2,
};

const weekdays = [
  [6, panelMessages.marketplaceSettings.weekdays], [7, panelMessages.marketplaceSettings.weekdays2], [1, panelMessages.marketplaceSettings.weekdays3], [2, panelMessages.marketplaceSettings.weekdays4],
  [3, panelMessages.marketplaceSettings.weekdays5], [4, panelMessages.marketplaceSettings.weekdays6], [5, panelMessages.marketplaceSettings.weekdays7],
] as const;

const loginMessages = {
  invalidPhone: panelMessages.marketplaceSettings.invalidPhone, sendFailed: panelMessages.marketplaceSettings.sendFailed, invalidCode: panelMessages.marketplaceSettings.invalidCode,
  expired: panelMessages.marketplaceSettings.expired, tooManyAttempts: panelMessages.marketplaceSettings.tooManyAttempts, blocked: panelMessages.marketplaceSettings.blocked,
  network: panelMessages.marketplaceSettings.network, designerError: panelMessages.marketplaceSettings.designerError,
};

type Value = string | number | null | string[] | number[] | Record<string, string>;
type Values = Record<string, Value>;
type Settings = { values: Values; defaults: Values; version: number; editable: boolean; history: boolean };
type History = {
  data: { id: number; actor: string; time: string; changes: { field: string; from: Value; to: Value }[] }[];
  last_page: number;
};

function display(value: Value) {
  if (value === null || value === "" || (Array.isArray(value) && !value.length)) return panelMessages.marketplaceSettings.message;
  if (Array.isArray(value)) return value.map(day => typeof day === "number"
    ? weekdays.find(([id]) => id === day)?.[1] : formatMarketplaceDate(day, "fa")).join("، ");
  if (typeof value === "object") return Object.values(value).join("، ") || panelMessages.marketplaceSettings.message;
  if (value === "fixed") return panelMessages.marketplaceSettings.message2;
  if (value === "percent") return panelMessages.marketplaceSettings.message3;
  if (typeof value === "number") return value.toLocaleString("fa");
  return value.replace(/[0-9]/g, digit => Number(digit).toLocaleString("fa")).replace(".", panelMessages.marketplaceSettings.message4);
}

function ChangeHistory({ version }: { version: number }) {
  const panelText = useTranslations("panel.marketplaceSettings");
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
      <Typography variant="h6">{panelText("typography")}</Typography>
      {!history ? <PanelSectionState error={error} retry={() => setRetry(retry + 1)} /> :
        history.data.length === 0 ? <Typography>{panelText("typography2")}</Typography> :
        history.data.map(row => <Stack key={row.id} spacing={1}>
          <Typography fontWeight="bold">{row.actor} · {formatMarketplaceDate(row.time, "fa", true)}</Typography>
          {row.changes.map(change => <Typography key={change.field} sx={{ overflowWrap: "anywhere" }}>
            {labels[change.field]} {panelText("typography3")} {display(change.from)} {panelText("typography4")} {display(change.to)}
          </Typography>)}
        </Stack>)}
      {history && history.last_page > 1 && <Stack direction="row">
        <Button disabled={page === 1} onClick={() => setPage(page - 1)}>{panelText("previous")}</Button>
        <Button disabled={page === history.last_page} onClick={() => setPage(page + 1)}>{panelText("next")}</Button>
      </Stack>}
    </Stack>
  </PanelFormCard>;
}

export default function MarketplaceSettings() {
  const panelText = useTranslations("panel.marketplaceSettings");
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
      setMessage(panelText("marketplaceSettings"));
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors ?? {});
      setMessage(error instanceof ApiError && error.status === 0 ? panelText("offline") :
        error instanceof ApiError && error.status === 409 ? panelText("marketplaceSettings2") :
        panelText("marketplaceSettings3"));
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
        <Typography sx={{ mb: 2 }}>{panelText("typography5")}</Typography>
        <Stack sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } }}>
          {Object.keys(labels).filter(key => key !== "holidays" && key !== "weekly_days_off" && !key.startsWith("otp_messages_")).map(key => {
            const type = key === "cancellation_type";
            const unit = key === "cancellation_amount" ? values.cancellation_type === "fixed" ? panelText("unit") : panelText("unit2") : "";
            const problem = errors[key] ?? errors["values." + key];
            return <TextField key={key} label={labels[key] + unit} select={type} disabled={disabled}
              value={values[key] ?? ""} placeholder={panelText("message")} error={!!problem}
              helperText={problem?.[0] ?? panelText("helperText", { value: hints[key] ?? "", value2: display(defaults[key]) })}
              onChange={event => change(key, type ? event.target.value : normalizeNumber(event.target.value))}>
              {type && [<MenuItem key="fixed" value="fixed">{panelText("message2")}</MenuItem>, <MenuItem key="percent" value="percent">{panelText("message3")}</MenuItem>]}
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
          <Typography variant="h6">{panelText("weekly_days_off")}</Typography>
          <Typography>{panelText("typography6")}</Typography>
          <FormGroup row>
            {weekdays.map(([day, label]) => <FormControlLabel key={day} label={label}
              control={<Checkbox checked={weekly.includes(day)} disabled={disabled || (weekly.length === 6 && !weekly.includes(day))}
                onChange={event => change("weekly_days_off", event.target.checked
                  ? [...weekly, day] : weekly.filter(value => value !== day))} />} />)}
          </FormGroup>
          <Typography variant="h6">{panelText("holidays")}</Typography>
          <Typography>{panelText("typography7")}</Typography>
          {holidays.map(date => <Stack key={date} direction="row" alignItems="center">
            {formatMarketplaceDate(date, "fa")}
            <Button disabled={disabled} onClick={() => change("holidays", holidays.filter(day => day !== date))}>{panelText("delete")}</Button>
          </Stack>)}
          <TextField type="date" disabled={disabled} label={panelText("label")} value=""
            slotProps={{ inputLabel: { shrink: true } }}
            onChange={event => { if (event.target.value && !holidays.includes(event.target.value)) change("holidays", [...holidays, event.target.value]); }} />
        </Stack>
      </PanelFormCard>
      {message && <Alert severity={message === panelText("marketplaceSettings") ? "success" : "error"}>{message}</Alert>}
      {editable && <Button type="submit" variant="contained" disabled={busy}>{panelText("button")}</Button>}
    </PanelForm>
    {settings.history && <ChangeHistory key={settings.version} version={settings.version} />}
  </Stack>;
}
