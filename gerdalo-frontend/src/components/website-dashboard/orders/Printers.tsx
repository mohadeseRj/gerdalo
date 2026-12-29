"use client";

import { useEffect, useState } from "react";
import { Alert, Autocomplete, Button, FormControlLabel, Stack, Switch, TableCell, TableRow, TextField, Typography } from "@mui/material";
import { PanelForm, PanelFormCard } from "@/components/panel/PanelForm";
import { PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient from "@/lib/api-client";
import { endpoint, failure } from "./shared";

type Model = { id: number; name: string };
type Printer = { id: number; name: string; phone: string; address: string; models: number[]; is_active: boolean };
type Data = { printers: Printer[]; models: Model[]; can: { update: boolean } };

const BLANK = { id: 0, name: "", phone: "", address: "", models: [] as number[], is_active: true };

export default function Printers() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [form, setForm] = useState<Printer>(BLANK);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    setError(undefined);
    apiClient<Data>(`${endpoint}/printers`, { requiresAuth: true, cache: "no-store" }).then(setData).catch(setError);
  }, [retry]);

  if (error || !data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  const names = new Map(data.models.map(model => [model.id, model.name]));

  async function save() {
    setBusy(true);
    setMessage(undefined);
    const { id, ...body } = form;
    try {
      await apiClient(`${endpoint}/printers${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", requiresAuth: true, body: JSON.stringify(body) });
      setMessage({ ok: true, text: "چاپخانه ذخیره شد." });
      setForm(BLANK);
      setRetry(value => value + 1);
    } catch (error) {
      // The typed values stay, so the same form can be sent again.
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setBusy(false);
    }
  }

  return <Stack spacing={3}>
    {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}
    <PanelFormCard>
      {!data.printers.length ? <Alert severity="info">هنوز چاپخانه‌ای ثبت نشده است.</Alert>
        : <PanelTable label="چاپخانه‌ها" columns={["نام", "شمارهٔ تماس", "آدرس", "محصولات قابل چاپ", "وضعیت", ""]}>
          {data.printers.map(printer => <TableRow key={printer.id}>
            <TableCell>{printer.name}</TableCell>
            <TableCell><bdi>{printer.phone}</bdi></TableCell>
            <TableCell>{printer.address}</TableCell>
            <TableCell>{printer.models.map(id => names.get(id)).filter(Boolean).join("، ")}</TableCell>
            <TableCell>{printer.is_active ? "فعال" : "غیرفعال"}</TableCell>
            <TableCell>{data.can.update && <Button onClick={() => { setMessage(undefined); setForm(printer); }}>ویرایش</Button>}</TableCell>
          </TableRow>)}
        </PanelTable>}
    </PanelFormCard>
    {data.can.update && <PanelFormCard>
      <PanelForm busy={busy} onSubmit={save}>
        <Typography component="h2" variant="h6">{form.id ? "ویرایش چاپخانه" : "ثبت چاپخانه"}</Typography>
        <TextField required label="نام" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} />
        <TextField required label="شمارهٔ تماس" value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })}
          slotProps={{ htmlInput: { dir: "ltr" } }} />
        <TextField required label="آدرس" multiline value={form.address} onChange={event => setForm({ ...form, address: event.target.value })} />
        <Autocomplete multiple options={data.models.map(model => model.id)} value={form.models} getOptionLabel={id => names.get(id) ?? String(id)}
          onChange={(_, models) => setForm({ ...form, models })} noOptionsText="محصولی پیدا نشد"
          renderInput={params => <TextField {...params} label="محصولات قابل چاپ" />} />
        <FormControlLabel label="فعال" control={<Switch checked={form.is_active} onChange={(_, is_active) => setForm({ ...form, is_active })} />} />
        <Stack direction="row" gap={1}>
          <Button type="submit" variant="contained" disabled={busy || !form.models.length}>ذخیره</Button>
          {form.id > 0 && <Button onClick={() => setForm(BLANK)} disabled={busy}>انصراف</Button>}
        </Stack>
      </PanelForm>
    </PanelFormCard>}
  </Stack>;
}
