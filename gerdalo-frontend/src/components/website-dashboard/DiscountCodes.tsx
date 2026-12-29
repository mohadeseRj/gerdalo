"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Autocomplete, Button, Checkbox, FormControlLabel, FormGroup, MenuItem, Stack, TableCell, TableRow, TextField, Typography } from "@mui/material";
import { JalaliDateTimePicker } from "@/components/common/JalaliDatePicker";
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import { PanelForm, PanelFormCard } from "@/components/panel/PanelForm";
import { PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { normalizeNumber } from "@/lib/marketplace-format";

const endpoint = "/v1/admin/discount-codes";
const parts = [["raw", "کالای خام"], ["print", "چاپ"], ["design", "طرح"]] as const;
const number = new Intl.NumberFormat("fa-IR");
const date = (value: string) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));

/** The picker reads wall time, so a server instant is turned into this browser's local time. */
const local = (value: string) => value && new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

type Code = {
  id?: number; version?: number; code: string; type: "percent" | "amount"; value: number | string;
  starts_at: string; ends_at: string; max_uses: number | string | null; max_amount: number | string | null;
  categories: number[] | null; parts: string[]; is_active: boolean; uses?: number; discounted?: number; deletable?: boolean;
};
type Data = { codes: Code[]; categories: { id: number; name: string }[] };

const empty: Code = {
  code: "", type: "percent", value: "", starts_at: "", ends_at: "", max_uses: "", max_amount: "",
  categories: null, parts: ["raw"], is_active: true,
};

export default function DiscountCodes() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState<Code>();
  const [removing, setRemoving] = useState<Code>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Data>(endpoint, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  if (!data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  function change(values: Partial<Code>) {
    setDraft(current => current && { ...current, ...values });
    setMessage(undefined);
    setErrors({});
  }
  function open(code: Code) {
    setDraft({ ...code, starts_at: local(code.starts_at), ends_at: local(code.ends_at), max_uses: code.max_uses ?? "", max_amount: code.max_amount ?? "" });
    setMessage(undefined);
    setErrors({});
  }
  const failure = (error: unknown) => error instanceof ApiError && error.status === 0 ? "اتصال اینترنت قطع شده است." :
    error instanceof ApiError && error.status === 409 ? "این کد تغییر کرده است. صفحه را دوباره بارگذاری کنید." :
    error instanceof ApiError && error.errors?.code ? error.errors.code[0] : "انجام نشد. مقدارها را بررسی کنید.";

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    if (!draft.starts_at || !draft.ends_at) {
      setErrors({ ...(!draft.starts_at && { starts_at: ["زمان شروع را وارد کنید."] }), ...(!draft.ends_at && { ends_at: ["زمان پایان را وارد کنید."] }) });
      return;
    }
    setBusy(true);
    setMessage(undefined);
    try {
      const saved = await apiClient<Code>(draft.id ? `${endpoint}/${draft.id}` : endpoint, {
        method: draft.id ? "PUT" : "POST", requiresAuth: true,
        body: JSON.stringify({
          ...draft, starts_at: new Date(draft.starts_at).toISOString(), ends_at: new Date(draft.ends_at).toISOString(),
          max_uses: draft.max_uses === "" ? null : draft.max_uses, max_amount: draft.max_amount === "" ? null : draft.max_amount,
        }),
      });
      setDraft(undefined);
      setMessage({ ok: true, text: `کد ${saved.code} ذخیره شد.` });
      setRetry(value => value + 1);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors ?? {});
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      await apiClient(`${endpoint}/${removing.id}`, { method: "DELETE", requiresAuth: true });
      setMessage({ ok: true, text: `کد ${removing.code} حذف شد.` });
      if (draft?.id === removing.id) setDraft(undefined);
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setRemoving(undefined);
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  const input = (key: "value" | "max_uses" | "max_amount", label: string, help?: string) => (
    <TextField label={label} disabled={busy} value={draft![key] ?? ""} error={!!errors[key]} helperText={errors[key]?.[0] ?? help}
      onChange={event => change({ [key]: normalizeNumber(event.target.value) })} />
  );
  const columns = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } };

  return <Stack spacing={3}>
    <PanelFormCard>
      <Stack spacing={2}>
        <Typography>هر سفارش یک کد می‌پذیرد. کد پس از تخفیف محصول و فقط روی اجزای انتخابی اعمال می‌شود؛ هزینهٔ ارسال و سهم طراح تغییر نمی‌کند.</Typography>
        {!data.codes.length ? <Alert severity="info">هنوز کدی ثبت نشده است.</Alert>
          : <PanelTable label="کدهای تخفیف" columns={["کد", "مقدار", "زمان", "تعداد استفاده", "مجموع تخفیف (تومان)", "وضعیت", ""]}>
            {data.codes.map(code => <TableRow key={code.id}>
              <TableCell><bdi>{code.code}</bdi></TableCell>
              <TableCell>{code.type === "percent" ? `${number.format(Number(code.value))}٪` : `${number.format(Number(code.value))} تومان`}</TableCell>
              <TableCell>{date(code.starts_at)} تا {date(code.ends_at)}</TableCell>
              <TableCell>{number.format(code.uses ?? 0)}{code.max_uses ? ` از ${number.format(Number(code.max_uses))}` : ""}</TableCell>
              <TableCell>{number.format(code.discounted ?? 0)}{code.max_amount ? ` از ${number.format(Number(code.max_amount))}` : ""}</TableCell>
              <TableCell>{code.is_active ? "فعال" : "غیرفعال"}</TableCell>
              <TableCell>
                <Button onClick={() => open(code)}>ویرایش</Button>
                {code.deletable && <Button color="error" onClick={() => setRemoving(code)}>حذف</Button>}
              </TableCell>
            </TableRow>)}
          </PanelTable>}
        <Button variant="contained" onClick={() => open(empty)} sx={{ alignSelf: "flex-start" }}>افزودن کد</Button>
      </Stack>
    </PanelFormCard>

    {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}

    {draft && <PanelForm onSubmit={save} busy={busy}>
      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{draft.id ? "ویرایش کد تخفیف" : "کد تخفیف تازه"}</Typography>
          <Stack sx={columns}>
            <TextField label="کد" disabled={busy} value={draft.code} error={!!errors.code}
              helperText={errors.code?.[0] ?? (draft.id ? undefined : "خالی بماند تا خودکار ساخته شود.")}
              onChange={event => change({ code: event.target.value })} />
            <TextField select label="نوع" disabled={busy} value={draft.type}
              onChange={event => change({ type: event.target.value as Code["type"] })}>
              <MenuItem value="percent">درصد</MenuItem>
              <MenuItem value="amount">مبلغ ثابت</MenuItem>
            </TextField>
            {input("value", draft.type === "percent" ? "درصد تخفیف" : "مبلغ تخفیف (تومان)")}
            <span />
            {(["starts_at", "ends_at"] as const).map(key => <JalaliDateTimePicker key={key} size="medium" disabled={busy}
              label={key === "starts_at" ? "شروع" : "پایان"} value={draft[key]} error={!!errors[key]} helperText={errors[key]?.[0]}
              onChange={value => change({ [key]: value })} />)}
            {input("max_uses", "سقف تعداد استفاده", "خالی یعنی بدون سقف.")}
            {input("max_amount", "سقف مجموع تخفیف (تومان)", "خالی یعنی بدون سقف.")}
          </Stack>
          <FormControlLabel label="فعال" control={<Checkbox checked={draft.is_active} disabled={busy}
            onChange={(_, checked) => change({ is_active: checked })} />} />
        </Stack>
      </PanelFormCard>

      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">دامنه</Typography>
          <FormGroup row>
            {parts.map(([value, label]) => <FormControlLabel key={value} label={label}
              control={<Checkbox checked={draft.parts.includes(value)} disabled={busy}
                onChange={(_, checked) => change({ parts: checked ? [...draft.parts, value] : draft.parts.filter(item => item !== value) })} />} />)}
          </FormGroup>
          {errors.parts && <Alert severity="error">دست‌کم یک جزء انتخاب کنید.</Alert>}
          <FormControlLabel label="همهٔ دسته‌ها" control={<Checkbox checked={draft.categories === null} disabled={busy}
            onChange={(_, checked) => change({ categories: checked ? null : [] })} />} />
          {draft.categories !== null && <Autocomplete multiple disableCloseOnSelect disabled={busy} options={data.categories}
            value={data.categories.filter(category => draft.categories!.includes(category.id))}
            getOptionLabel={category => category.name} getOptionKey={category => category.id} isOptionEqualToValue={(a, b) => a.id === b.id}
            onChange={(_, selected) => change({ categories: selected.map(category => category.id) })}
            renderInput={params => <TextField {...params} label="دسته‌های مجاز" error={!!errors.categories}
              helperText={errors.categories?.[0] ?? "زیردسته‌ها هم مشمول‌اند."} />} />}
        </Stack>
      </PanelFormCard>

      <Stack direction="row" spacing={1}>
        <Button type="submit" variant="contained" disabled={busy}>ذخیرهٔ کد</Button>
        <Button disabled={busy} onClick={() => setDraft(undefined)}>انصراف</Button>
      </Stack>
    </PanelForm>}

    <PanelConfirmDialog open={!!removing} title="حذف کد تخفیف" description={`کد ${removing?.code ?? ""} حذف شود؟`}
      cancel="انصراف" confirm="حذف" busy={busy} onCancel={() => setRemoving(undefined)} onConfirm={() => void remove()} />
  </Stack>;
}
