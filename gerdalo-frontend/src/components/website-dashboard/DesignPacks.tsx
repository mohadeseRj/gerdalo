"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Autocomplete, Button, Checkbox, FormControlLabel, Stack, TableCell, TableRow, TextField, Typography } from "@mui/material";
import { PanelForm, PanelFormCard } from "@/components/panel/PanelForm";
import { PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { normalizeNumber } from "@/lib/marketplace-format";

const endpoint = "/v1/admin/design-packs";
const number = new Intl.NumberFormat("fa-IR");
const digits = (value: string) => normalizeNumber(value).replace(/\D/g, "");

type Pack = {
  id?: number; version?: number; name_fa: string; name_en: string; description_fa: string | null; description_en: string | null;
  price_toman: number | string; categories: number[]; models: number[]; position: number | string; is_active: boolean;
};
type Option = { id: number; name: string };
type Data = { packs: Pack[]; rush_toman: number | null; rush_version: number; categories: Option[]; models: Option[] };

const empty: Pack = {
  name_fa: "", name_en: "", description_fa: "", description_en: "", price_toman: "", categories: [], models: [], position: 0, is_active: true,
};

export default function DesignPacks() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState<Pack>();
  const [rush, setRush] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Data>(endpoint, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(next => { setData(next); setRush(next.rush_toman === null ? "" : String(next.rush_toman)); })
      .catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  if (!data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  function change(values: Partial<Pack>) {
    setDraft(current => current && { ...current, ...values });
    setMessage(undefined);
    setErrors({});
  }
  function open(pack: Pack) {
    setDraft({ ...pack, description_fa: pack.description_fa ?? "", description_en: pack.description_en ?? "" });
    setMessage(undefined);
    setErrors({});
  }
  const failure = (error: unknown) => !(error instanceof ApiError) ? "انجام نشد. دوباره تلاش کنید." :
    !error.status ? "اتصال اینترنت قطع شده است." :
      error.status === 409 ? "این مقدار را همکار دیگری تغییر داده است. صفحه را دوباره بارگذاری کنید." :
        "انجام نشد. مقدارها را بررسی کنید.";

  async function send(action: () => Promise<unknown>, done: string, after?: () => void) {
    if (busy) return;
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
      after?.();
      setMessage({ ok: true, text: done });
      setRetry(value => value + 1);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors ?? {});
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setBusy(false);
    }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    void send(() => apiClient(draft!.id ? `${endpoint}/${draft!.id}` : endpoint, {
      method: draft!.id ? "PUT" : "POST", requiresAuth: true, body: JSON.stringify(draft),
    }), "پک ذخیره شد.", () => setDraft(undefined));
  }
  function saveRush(event: FormEvent) {
    event.preventDefault();
    void send(() => apiClient(`${endpoint}/rush`, {
      method: "PUT", requiresAuth: true, body: JSON.stringify({ rush_toman: rush === "" ? null : rush, version: data!.rush_version }),
    }), "تعرفهٔ «عجله دارم» ذخیره شد.");
  }

  const text = (key: "name_fa" | "name_en" | "description_fa" | "description_en", label: string, dir?: "ltr") =>
    <TextField label={label} disabled={busy} value={draft![key] ?? ""} error={!!errors[key]} helperText={errors[key]?.[0]}
      required={key.startsWith("name")} multiline={key.startsWith("description")} minRows={key.startsWith("description") ? 3 : undefined}
      onChange={event => change({ [key]: event.target.value })}
      slotProps={{ htmlInput: { dir, maxLength: key.startsWith("name") ? 100 : 1000 } }} />;
  const scope = (key: "categories" | "models", label: string, options: Option[]) =>
    <Autocomplete multiple disableCloseOnSelect disabled={busy} options={options}
      value={options.filter(option => draft![key].includes(option.id))}
      getOptionLabel={option => option.name} getOptionKey={option => option.id} isOptionEqualToValue={(a, b) => a.id === b.id}
      onChange={(_, selected) => change({ [key]: selected.map(option => option.id) })}
      renderInput={params => <TextField {...params} label={label} error={!!errors[key]} helperText={errors[key]?.[0]} />} />;
  const columns = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } };
  const names = (pack: Pack) => [
    ...data.categories.filter(item => pack.categories.includes(item.id)).map(item => `دستهٔ ${item.name}`),
    ...data.models.filter(item => pack.models.includes(item.id)).map(item => item.name),
  ].join("، ");

  return <Stack spacing={3}>
    <PanelFormCard>
      <Stack spacing={2}>
        <Typography>قیمت پک شامل هزینهٔ چاپ است و کد تخفیف روی آن اعمال نمی‌شود. تغییر پک روی سفارش‌های پرداخت‌شده اثر ندارد.</Typography>
        {!data.packs.length ? <Alert severity="info">هنوز پکی ثبت نشده است. تا وقتی پک فعالی نباشد، مسیر سفارش طراحی در سایت پنهان است.</Alert>
          : <PanelTable label="پک‌های طراحی" columns={["ترتیب", "نام", "قیمت (تومان)", "محصولات مجاز", "وضعیت", ""]}>
            {data.packs.map(pack => <TableRow key={pack.id}>
              <TableCell>{number.format(Number(pack.position))}</TableCell>
              <TableCell>{pack.name_fa}</TableCell>
              <TableCell>{number.format(Number(pack.price_toman))}</TableCell>
              <TableCell>{names(pack)}</TableCell>
              <TableCell>{pack.is_active ? "فعال" : "غیرفعال"}</TableCell>
              <TableCell><Button disabled={busy} onClick={() => open(pack)}>ویرایش</Button></TableCell>
            </TableRow>)}
          </PanelTable>}
        <Button variant="contained" onClick={() => open(empty)} sx={{ alignSelf: "flex-start" }}>افزودن پک</Button>
      </Stack>
    </PanelFormCard>

    {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}

    {draft && <PanelForm onSubmit={save} busy={busy}>
      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{draft.id ? "ویرایش پک" : "پک تازه"}</Typography>
          <Stack sx={columns}>
            {text("name_fa", "نام فارسی")}
            {text("name_en", "نام انگلیسی", "ltr")}
            {text("description_fa", "توضیح فارسی")}
            {text("description_en", "توضیح انگلیسی", "ltr")}
            {(["price_toman", "position"] as const).map(key => <TextField key={key} required disabled={busy}
              label={key === "price_toman" ? "قیمت شامل چاپ (تومان)" : "ترتیب نمایش"} value={draft[key]}
              error={!!errors[key]} helperText={errors[key]?.[0]} slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }}
              onChange={event => change({ [key]: digits(event.target.value) })} />)}
          </Stack>
          {scope("categories", "دسته‌های مجاز (زیردسته‌ها هم مشمول‌اند)", data.categories)}
          {scope("models", "محصولات مجاز", data.models)}
          <FormControlLabel label="فعال" control={<Checkbox checked={draft.is_active} disabled={busy}
            onChange={(_, checked) => change({ is_active: checked })} />} />
        </Stack>
      </PanelFormCard>
      <Stack direction="row" spacing={1}>
        <Button type="submit" variant="contained" disabled={busy}>ذخیرهٔ پک</Button>
        <Button disabled={busy} onClick={() => setDraft(undefined)}>انصراف</Button>
      </Stack>
    </PanelForm>}

    <PanelForm onSubmit={saveRush} busy={busy}>
      <PanelFormCard>
        <Stack spacing={2} alignItems="flex-start">
          <Typography variant="h6">تعرفهٔ «عجله دارم»</Typography>
          <TextField label="مبلغ (تومان)" disabled={busy} value={rush} error={!!errors.rush_toman}
            helperText={errors.rush_toman?.[0] ?? "برای هر پک یک بار گرفته می‌شود. خالی یعنی گزینه در سایت نمایش داده نمی‌شود."}
            slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }} onChange={event => setRush(digits(event.target.value))} />
          <Button type="submit" variant="contained" disabled={busy}>ذخیرهٔ تعرفه</Button>
        </Stack>
      </PanelFormCard>
    </PanelForm>
  </Stack>;
}
