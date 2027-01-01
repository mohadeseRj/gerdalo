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
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const endpoint = "/v1/admin/shipping-methods";
const weekdays = [[6, panelMessages.shippingMethods.weekdays], [7, panelMessages.shippingMethods.weekdays2], [1, panelMessages.shippingMethods.weekdays3], [2, panelMessages.shippingMethods.weekdays4], [3, panelMessages.shippingMethods.weekdays5], [4, panelMessages.shippingMethods.weekdays6], [5, panelMessages.shippingMethods.weekdays7]] as const;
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
  const panelText = useTranslations("panel.shippingMethods");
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
      setMessage(panelText("shippingMethods"));
      setRetry(value => value + 1);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors ?? {});
      setMessage(error instanceof ApiError && error.status === 0 ? panelText("offline") :
        error instanceof ApiError && error.status === 409 ? panelText("shippingMethods2") :
        panelText("shippingMethods3"));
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
        <Typography>{panelText("typography")} <Link href={PageUrls.WebsiteDashboard.Settings}>{panelText("link")}</Link> {panelText("typography2")}</Typography>
        {!data.methods.length ? <Alert severity="info">{panelText("alert")}</Alert>
          : <PanelTable label={panelText("label")} columns={[panelText("name"), panelText("columns"), panelText("columns2"), panelText("columns3"), panelText("status"), ""]}>
            {data.methods.map(method => <TableRow key={method.id}>
              <TableCell>{method.name_fa}</TableCell>
              <TableCell>{method.kind === "courier" ? panelText("tableCell") : panelText("tableCell2")}</TableCell>
              <TableCell>{method.cities === null ? panelText("tableCell3") : number.format(method.cities.length)}</TableCell>
              <TableCell>{number.format(Number(method.cost))}</TableCell>
              <TableCell>{method.is_active ? panelText("tableCell4") : panelText("tableCell5")}</TableCell>
              <TableCell><Button onClick={() => open(method)}>{data.editable ? panelText("edit") : panelText("button")}</Button></TableCell>
            </TableRow>)}
          </PanelTable>}
        {data.editable && <Button variant="contained" onClick={() => open(empty)} sx={{ alignSelf: "flex-start" }}>{panelText("button2")}</Button>}
      </Stack>
    </PanelFormCard>

    {message && <Alert severity={message === panelText("shippingMethods") ? "success" : "error"}>{message}</Alert>}

    {draft && <PanelForm onSubmit={save} busy={busy}>
      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{draft.id ? panelText("typography3") : panelText("typography4")}</Typography>
          <Stack sx={columns}>
            <TextField select label={panelText("columns")} disabled={disabled || !!draft.id} value={draft.kind}
              onChange={event => change({ kind: event.target.value as Method["kind"] })}>
              <MenuItem value="post">{panelText("tableCell2")}</MenuItem>
              <MenuItem value="courier">{panelText("tableCell")}</MenuItem>
            </TextField>
            {input("name_fa", panelText("stack"))}
            {input("name_en", panelText("stack2"))}
            {input("cost", panelText("columns3"), true)}
            {input("free_from", panelText("stack3"), true, panelText("stack4"))}
            {input("days_min", draft.kind === "courier" ? panelText("stack5") : panelText("stack6"), true)}
            {draft.kind === "post" && input("days_max", panelText("stack7"), true)}
          </Stack>
          <FormControlLabel label={panelText("tableCell4")} control={<Checkbox checked={draft.is_active} disabled={disabled}
            onChange={(_, checked) => change({ is_active: checked })} />} />
        </Stack>
      </PanelFormCard>

      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{panelText("columns2")}</Typography>
          <FormControlLabel label={panelText("tableCell3")} control={<Checkbox checked={draft.cities === null} disabled={disabled}
            onChange={(_, checked) => change({ cities: checked ? null : [] })} />} />
          {draft.cities !== null && <>
            <Autocomplete options={data.locations} value={null} disabled={disabled} blurOnSelect getOptionLabel={province => province.name}
              onChange={(_, province) => { if (province) change({ cities: [...new Set([...draft.cities!, ...province.cities.map(city => city.id)])] }); }}
              renderInput={params => <TextField {...params} label={panelText("label2")} />} />
            <Autocomplete multiple disableCloseOnSelect limitTags={20} disabled={disabled} options={cities}
              value={cities.filter(city => draft.cities!.includes(city.id))} groupBy={city => city.province}
              getOptionLabel={city => city.name} getOptionKey={city => city.id} isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(_, selected) => change({ cities: selected.map(city => city.id) })}
              renderInput={params => <TextField {...params} label={panelText("columns2")} error={!!errors.cities} helperText={errors.cities?.[0]} />} />
          </>}
        </Stack>
      </PanelFormCard>

      {draft.kind === "courier" && <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{panelText("typography5")}</Typography>
          <FormGroup row>
            {weekdays.map(([value, label]) => <FormControlLabel key={value} label={label}
              control={<Checkbox checked={draft.weekdays.includes(value)} disabled={disabled}
                onChange={(_, checked) => change({ weekdays: checked ? [...draft.weekdays, value] : draft.weekdays.filter(item => item !== value) })} />} />)}
          </FormGroup>
          {errors.weekdays && <Alert severity="error">{panelText("alert2")}</Alert>}
          <Typography variant="h6">{panelText("typography6")}</Typography>
          {draft.slots.map((slot, index) => {
            const set = (values: Partial<Slot>) => change({ slots: draft.slots.map((item, i) => i === index ? { ...item, ...values } : item) });
            const problem = (key: string) => errors[`slots.${index}.${key}`];
            return <Stack key={index} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
              <TextField type="time" label={panelText("label3")} value={slot.from} disabled={disabled} error={!!problem("from")}
                onChange={event => set({ from: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
              <TextField type="time" label={panelText("label4")} value={slot.to} disabled={disabled} error={!!problem("to")}
                onChange={event => set({ to: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
              <TextField label={panelText("label5")} value={slot.capacity} disabled={disabled} error={!!problem("capacity")}
                onChange={event => set({ capacity: normalizeNumber(event.target.value) })} />
              <Button color="error" disabled={disabled || draft.slots.length === 1}
                onClick={() => change({ slots: draft.slots.filter((_, i) => i !== index) })}>{panelText("button3")}</Button>
            </Stack>;
          })}
          {errors.slots && <Alert severity="error">{errors.slots[0]}</Alert>}
          <Button disabled={disabled || draft.slots.length === 12} sx={{ alignSelf: "flex-start" }}
            onClick={() => change({ slots: [...draft.slots, { from: "", to: "", capacity: 5 }] })}>{panelText("button4")}</Button>
        </Stack>
      </PanelFormCard>}

      <Stack direction="row" spacing={1}>
        {data.editable && <Button type="submit" variant="contained" disabled={busy}>{panelText("button5")}</Button>}
        <Button disabled={busy} onClick={() => setDraft(undefined)}>{panelText("cancel")}</Button>
      </Stack>
    </PanelForm>}
  </Stack>;
}
