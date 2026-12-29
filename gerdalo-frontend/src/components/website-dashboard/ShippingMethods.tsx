"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Autocomplete, Button, Checkbox, FormControlLabel, FormGroup, MenuItem, Stack, TableCell, TableRow, TextField, Typography } from "@mui/material";
import { PanelForm, PanelFormCard } from "@/components/panel/PanelForm";
import { PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { Link } from "@/i18n/routing";
import apiClient, { ApiError } from "@/lib/api-client";
import { normalizeNumber } from "@/lib/marketplace-format";
import { PageUrls } from "@/lib/pages";

const endpoint = "/v1/admin/shipping-methods";
const weekdays = [[6, "شنبه"], [7, "یکشنبه"], [1, "دوشنبه"], [2, "سه‌شنبه"], [3, "چهارشنبه"], [4, "پنجشنبه"], [5, "جمعه"]] as const;
const number = new Intl.NumberFormat("fa-IR");

type Slot = { from: string; to: string; capacity: number | string };
type Method = {
  id?: number; version?: number; kind: "post" | "courier"; name_fa: string; name_en: string; cities: number[] | null;
  cost: number | string; free_from: number | string | null; days_min: number | string; days_max: number | string;
  weekdays: number[]; slots: Slot[]; is_active: boolean;
};
type Province = { id: number; name: string; cities: { id: number; name: string }[] };
type Data = { methods: Method[]; locations: Province[]; editable: boolean };

const empty: Method = {
  kind: "post", name_fa: "", name_en: "", cities: null, cost: "", free_from: "", days_min: 1, days_max: 3,
  weekdays: [6, 7, 1, 2, 3, 4], slots: [{ from: "09:00", to: "12:00", capacity: 5 }], is_active: true,
};

export default function ShippingMethods() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState<Method>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Data>(endpoint, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  if (!data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;
  const cities = data.locations.flatMap(province => province.cities.map(city => ({ ...city, province: province.name })));
  const disabled = !data.editable || busy;

  function change(values: Partial<Method>) {
    setDraft(current => current && { ...current, ...values });
    setMessage("");
    setErrors({});
  }
  function open(method: Method) {
    setDraft({ ...method, free_from: method.free_from ?? "", weekdays: method.kind === "courier" ? method.weekdays : empty.weekdays,
      slots: method.kind === "courier" ? method.slots : empty.slots });
    setMessage("");
    setErrors({});
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || disabled) return;
    setBusy(true);
    setMessage("");
    try {
      await apiClient(draft.id ? `${endpoint}/${draft.id}` : endpoint, {
        method: draft.id ? "PUT" : "POST", requiresAuth: true,
        body: JSON.stringify({ ...draft, free_from: draft.free_from === "" ? null : draft.free_from }),
      });
      setDraft(undefined);
      setMessage("روش ارسال ذخیره شد.");
      setRetry(value => value + 1);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors ?? {});
      setMessage(error instanceof ApiError && error.status === 0 ? "اتصال اینترنت قطع شده است." :
        error instanceof ApiError && error.status === 409 ? "این روش تغییر کرده است. صفحه را دوباره بارگذاری کنید." :
        "ذخیره انجام نشد. مقدارها را بررسی کنید.");
    } finally {
      setBusy(false);
    }
  }

  const input = (key: "name_fa" | "name_en" | "cost" | "free_from" | "days_min" | "days_max", label: string, numeric = false, help?: string) => (
    <TextField label={label} disabled={disabled} value={draft![key] ?? ""} error={!!errors[key]} helperText={errors[key]?.[0] ?? help}
      onChange={event => change({ [key]: numeric ? normalizeNumber(event.target.value) : event.target.value })} />
  );
  const columns = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } };

  return <Stack spacing={3}>
    <PanelFormCard>
      <Stack spacing={2}>
        <Typography>زمان آماده‌سازی در هر دسته و تعطیلات در <Link href={PageUrls.WebsiteDashboard.Settings}>تنظیمات</Link> ثبت می‌شوند.</Typography>
        {!data.methods.length ? <Alert severity="info">هنوز روش ارسالی ثبت نشده است. تا ثبت نشود، خریدار نمی‌تواند ادامه دهد.</Alert>
          : <PanelTable label="روش‌های ارسال" columns={["نام", "نوع", "شهرها", "هزینه (تومان)", "وضعیت", ""]}>
            {data.methods.map(method => <TableRow key={method.id}>
              <TableCell>{method.name_fa}</TableCell>
              <TableCell>{method.kind === "courier" ? "پیک" : "پست"}</TableCell>
              <TableCell>{method.cities === null ? "همهٔ شهرها" : number.format(method.cities.length)}</TableCell>
              <TableCell>{number.format(Number(method.cost))}</TableCell>
              <TableCell>{method.is_active ? "فعال" : "غیرفعال"}</TableCell>
              <TableCell><Button onClick={() => open(method)}>{data.editable ? "ویرایش" : "دیدن"}</Button></TableCell>
            </TableRow>)}
          </PanelTable>}
        {data.editable && <Button variant="contained" onClick={() => open(empty)} sx={{ alignSelf: "flex-start" }}>افزودن روش</Button>}
      </Stack>
    </PanelFormCard>

    {message && <Alert severity={message === "روش ارسال ذخیره شد." ? "success" : "error"}>{message}</Alert>}

    {draft && <PanelForm onSubmit={save} busy={busy}>
      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{draft.id ? "ویرایش روش ارسال" : "روش ارسال تازه"}</Typography>
          <Stack sx={columns}>
            <TextField select label="نوع" disabled={disabled || !!draft.id} value={draft.kind}
              onChange={event => change({ kind: event.target.value as Method["kind"] })}>
              <MenuItem value="post">پست</MenuItem>
              <MenuItem value="courier">پیک</MenuItem>
            </TextField>
            {input("name_fa", "نام فارسی")}
            {input("name_en", "نام انگلیسی")}
            {input("cost", "هزینه (تومان)", true)}
            {input("free_from", "حد ارسال رایگان (تومان)", true, "خالی یعنی ارسال رایگان ندارد.")}
            {input("days_min", draft.kind === "courier" ? "فاصلهٔ تحویل پس از آماده‌سازی (روز کاری)" : "کمترین زمان ارسال (روز کاری)", true)}
            {draft.kind === "post" && input("days_max", "بیشترین زمان ارسال (روز کاری)", true)}
          </Stack>
          <FormControlLabel label="فعال" control={<Checkbox checked={draft.is_active} disabled={disabled}
            onChange={(_, checked) => change({ is_active: checked })} />} />
        </Stack>
      </PanelFormCard>

      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">شهرها</Typography>
          <FormControlLabel label="همهٔ شهرها" control={<Checkbox checked={draft.cities === null} disabled={disabled}
            onChange={(_, checked) => change({ cities: checked ? null : [] })} />} />
          {draft.cities !== null && <>
            <Autocomplete options={data.locations} value={null} disabled={disabled} blurOnSelect getOptionLabel={province => province.name}
              onChange={(_, province) => { if (province) change({ cities: [...new Set([...draft.cities!, ...province.cities.map(city => city.id)])] }); }}
              renderInput={params => <TextField {...params} label="افزودن همهٔ شهرهای یک استان" />} />
            <Autocomplete multiple disableCloseOnSelect limitTags={20} disabled={disabled} options={cities}
              value={cities.filter(city => draft.cities!.includes(city.id))} groupBy={city => city.province}
              getOptionLabel={city => city.name} getOptionKey={city => city.id} isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(_, selected) => change({ cities: selected.map(city => city.id) })}
              renderInput={params => <TextField {...params} label="شهرها" error={!!errors.cities} helperText={errors.cities?.[0]} />} />
          </>}
        </Stack>
      </PanelFormCard>

      {draft.kind === "courier" && <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">روزهای پیک</Typography>
          <FormGroup row>
            {weekdays.map(([value, label]) => <FormControlLabel key={value} label={label}
              control={<Checkbox checked={draft.weekdays.includes(value)} disabled={disabled}
                onChange={(_, checked) => change({ weekdays: checked ? [...draft.weekdays, value] : draft.weekdays.filter(item => item !== value) })} />} />)}
          </FormGroup>
          {errors.weekdays && <Alert severity="error">دست‌کم یک روز انتخاب کنید.</Alert>}
          <Typography variant="h6">بازه‌ها و ظرفیت</Typography>
          {draft.slots.map((slot, index) => {
            const set = (values: Partial<Slot>) => change({ slots: draft.slots.map((item, i) => i === index ? { ...item, ...values } : item) });
            const problem = (key: string) => errors[`slots.${index}.${key}`];
            return <Stack key={index} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
              <TextField type="time" label="از" value={slot.from} disabled={disabled} error={!!problem("from")}
                onChange={event => set({ from: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
              <TextField type="time" label="تا" value={slot.to} disabled={disabled} error={!!problem("to")}
                onChange={event => set({ to: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
              <TextField label="ظرفیت" value={slot.capacity} disabled={disabled} error={!!problem("capacity")}
                onChange={event => set({ capacity: normalizeNumber(event.target.value) })} />
              <Button color="error" disabled={disabled || draft.slots.length === 1}
                onClick={() => change({ slots: draft.slots.filter((_, i) => i !== index) })}>حذف بازه</Button>
            </Stack>;
          })}
          {errors.slots && <Alert severity="error">{errors.slots[0]}</Alert>}
          <Button disabled={disabled || draft.slots.length === 12} sx={{ alignSelf: "flex-start" }}
            onClick={() => change({ slots: [...draft.slots, { from: "", to: "", capacity: 5 }] })}>افزودن بازه</Button>
        </Stack>
      </PanelFormCard>}

      <Stack direction="row" spacing={1}>
        {data.editable && <Button type="submit" variant="contained" disabled={busy}>ذخیرهٔ روش</Button>}
        <Button disabled={busy} onClick={() => setDraft(undefined)}>انصراف</Button>
      </Stack>
    </PanelForm>}
  </Stack>;
}
