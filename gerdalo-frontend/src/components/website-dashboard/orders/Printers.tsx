"use client";

import { useEffect, useState } from "react";
import { Alert, Autocomplete, Button, FormControlLabel, Stack, Switch, TableCell, TableRow, TextField, Typography } from "@mui/material";
import { PanelForm, PanelFormCard } from "@/components/panel/PanelForm";
import { PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient from "@/lib/api-client";
import { endpoint, failure } from "./shared";
import { useTranslations } from "next-intl";

type Model = { id: number; name: string };
type Printer = { id: number; name: string; phone: string; address: string; models: number[]; is_active: boolean };
type Data = { printers: Printer[]; models: Model[]; can: { update: boolean } };

const BLANK = { id: 0, name: "", phone: "", address: "", models: [] as number[], is_active: true };

export default function Printers() {
  const panelText = useTranslations("panel.printers");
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
      setMessage({ ok: true, text: panelText("text") });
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
      {!data.printers.length ? <Alert severity="info">{panelText("alert")}</Alert>
        : <PanelTable label={panelText("label")} columns={[panelText("name"), panelText("columns"), panelText("columns2"), panelText("columns3"), panelText("status"), ""]}>
          {data.printers.map(printer => <TableRow key={printer.id}>
            <TableCell>{printer.name}</TableCell>
            <TableCell><bdi>{printer.phone}</bdi></TableCell>
            <TableCell>{printer.address}</TableCell>
            <TableCell>{printer.models.map(id => names.get(id)).filter(Boolean).join("، ")}</TableCell>
            <TableCell>{printer.is_active ? panelText("tableCell") : panelText("tableCell2")}</TableCell>
            <TableCell>{data.can.update && <Button onClick={() => { setMessage(undefined); setForm(printer); }}>{panelText("edit")}</Button>}</TableCell>
          </TableRow>)}
        </PanelTable>}
    </PanelFormCard>
    {data.can.update && <PanelFormCard>
      <PanelForm busy={busy} onSubmit={save}>
        <Typography component="h2" variant="h6">{form.id ? panelText("typography") : panelText("typography2")}</Typography>
        <TextField required label={panelText("name")} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} />
        <TextField required label={panelText("columns")} value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })}
          slotProps={{ htmlInput: { dir: "ltr" } }} />
        <TextField required label={panelText("columns2")} multiline value={form.address} onChange={event => setForm({ ...form, address: event.target.value })} />
        <Autocomplete multiple options={data.models.map(model => model.id)} value={form.models} getOptionLabel={id => names.get(id) ?? String(id)}
          onChange={(_, models) => setForm({ ...form, models })} noOptionsText={panelText("noOptionsText")}
          renderInput={params => <TextField {...params} label={panelText("columns3")} />} />
        <FormControlLabel label={panelText("tableCell")} control={<Switch checked={form.is_active} onChange={(_, is_active) => setForm({ ...form, is_active })} />} />
        <Stack direction="row" gap={1}>
          <Button type="submit" variant="contained" disabled={busy || !form.models.length}>{panelText("save")}</Button>
          {form.id > 0 && <Button onClick={() => setForm(BLANK)} disabled={busy}>{panelText("cancel")}</Button>}
        </Stack>
      </PanelForm>
    </PanelFormCard>}
  </Stack>;
}
