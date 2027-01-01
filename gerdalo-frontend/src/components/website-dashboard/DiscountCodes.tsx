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
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const endpoint = "/v1/admin/discount-codes";
const parts = [["raw", panelMessages.discountCodes.parts], ["print", panelMessages.discountCodes.parts2], ["design", panelMessages.discountCodes.parts3]] as const;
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
  const panelText = useTranslations("panel.discountCodes");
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
  const failure = (error: unknown) => error instanceof ApiError && error.status === 0 ? panelText("offline") :
    error instanceof ApiError && error.status === 409 ? panelText("failure") :
    error instanceof ApiError && error.errors?.code ? error.errors.code[0] : panelText("failure2");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy) return;
    if (!draft.starts_at || !draft.ends_at) {
      setErrors({ ...(!draft.starts_at && { starts_at: [panelText("starts_at")] }), ...(!draft.ends_at && { ends_at: [panelText("ends_at")] }) });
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
      setMessage({ ok: true, text: panelText("text", { code: saved.code }) });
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
      setMessage({ ok: true, text: panelText("text2", { code: removing.code }) });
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
        <Typography>{panelText("typography")}</Typography>
        {!data.codes.length ? <Alert severity="info">{panelText("alert")}</Alert>
          : <PanelTable label={panelText("label")} columns={[panelText("columns"), panelText("columns2"), panelText("columns3"), panelText("columns4"), panelText("columns5"), panelText("status"), ""]}>
            {data.codes.map(code => <TableRow key={code.id}>
              <TableCell><bdi>{code.code}</bdi></TableCell>
              <TableCell>{code.type === "percent" ? panelText("tableCell", { value: number.format(Number(code.value)) }) : panelText("tableCell2", { value: number.format(Number(code.value)) })}</TableCell>
              <TableCell>{date(code.starts_at)} {panelText("tableCell3")} {date(code.ends_at)}</TableCell>
              <TableCell>{number.format(code.uses ?? 0)}{code.max_uses ? panelText("tableCell4", { value: number.format(Number(code.max_uses)) }) : ""}</TableCell>
              <TableCell>{number.format(code.discounted ?? 0)}{code.max_amount ? panelText("tableCell4", { value: number.format(Number(code.max_amount)) }) : ""}</TableCell>
              <TableCell>{code.is_active ? panelText("tableCell5") : panelText("tableCell6")}</TableCell>
              <TableCell>
                <Button onClick={() => open(code)}>{panelText("edit")}</Button>
                {code.deletable && <Button color="error" onClick={() => setRemoving(code)}>{panelText("delete")}</Button>}
              </TableCell>
            </TableRow>)}
          </PanelTable>}
        <Button variant="contained" onClick={() => open(empty)} sx={{ alignSelf: "flex-start" }}>{panelText("button")}</Button>
      </Stack>
    </PanelFormCard>

    {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}

    {draft && <PanelForm onSubmit={save} busy={busy}>
      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{draft.id ? panelText("typography2") : panelText("typography3")}</Typography>
          <Stack sx={columns}>
            <TextField label={panelText("columns")} disabled={busy} value={draft.code} error={!!errors.code}
              helperText={errors.code?.[0] ?? (draft.id ? undefined : panelText("helperText"))}
              onChange={event => change({ code: event.target.value })} />
            <TextField select label={panelText("label2")} disabled={busy} value={draft.type}
              onChange={event => change({ type: event.target.value as Code["type"] })}>
              <MenuItem value="percent">{panelText("menuItem")}</MenuItem>
              <MenuItem value="amount">{panelText("menuItem2")}</MenuItem>
            </TextField>
            {input("value", draft.type === "percent" ? panelText("stack") : panelText("stack2"))}
            <span />
            {(["starts_at", "ends_at"] as const).map(key => <JalaliDateTimePicker key={key} size="medium" disabled={busy}
              label={key === "starts_at" ? panelText("label3") : panelText("label4")} value={draft[key]} error={!!errors[key]} helperText={errors[key]?.[0]}
              onChange={value => change({ [key]: value })} />)}
            {input("max_uses", panelText("stack3"), panelText("stack4"))}
            {input("max_amount", panelText("stack5"), panelText("stack4"))}
          </Stack>
          <FormControlLabel label={panelText("tableCell5")} control={<Checkbox checked={draft.is_active} disabled={busy}
            onChange={(_, checked) => change({ is_active: checked })} />} />
        </Stack>
      </PanelFormCard>

      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{panelText("typography4")}</Typography>
          <FormGroup row>
            {parts.map(([value, label]) => <FormControlLabel key={value} label={label}
              control={<Checkbox checked={draft.parts.includes(value)} disabled={busy}
                onChange={(_, checked) => change({ parts: checked ? [...draft.parts, value] : draft.parts.filter(item => item !== value) })} />} />)}
          </FormGroup>
          {errors.parts && <Alert severity="error">{panelText("alert2")}</Alert>}
          <FormControlLabel label={panelText("label5")} control={<Checkbox checked={draft.categories === null} disabled={busy}
            onChange={(_, checked) => change({ categories: checked ? null : [] })} />} />
          {draft.categories !== null && <Autocomplete multiple disableCloseOnSelect disabled={busy} options={data.categories}
            value={data.categories.filter(category => draft.categories!.includes(category.id))}
            getOptionLabel={category => category.name} getOptionKey={category => category.id} isOptionEqualToValue={(a, b) => a.id === b.id}
            onChange={(_, selected) => change({ categories: selected.map(category => category.id) })}
            renderInput={params => <TextField {...params} label={panelText("label6")} error={!!errors.categories}
              helperText={errors.categories?.[0] ?? panelText("helperText2")} />} />}
        </Stack>
      </PanelFormCard>

      <Stack direction="row" spacing={1}>
        <Button type="submit" variant="contained" disabled={busy}>{panelText("button2")}</Button>
        <Button disabled={busy} onClick={() => setDraft(undefined)}>{panelText("cancel")}</Button>
      </Stack>
    </PanelForm>}

    <PanelConfirmDialog open={!!removing} title={panelText("title")} description={panelText("description", { code: removing?.code ?? "" })}
      cancel={panelText("cancel")} confirm={panelText("delete")} busy={busy} onCancel={() => setRemoving(undefined)} onConfirm={() => void remove()} />
  </Stack>;
}
