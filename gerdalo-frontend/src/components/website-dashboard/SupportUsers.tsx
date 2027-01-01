"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { statuses } from "./orders/shared";
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  MenuItem, Pagination, Stack, TextField, Typography } from "@mui/material";
import { useAuth } from "@/contexts/AuthContext";
import apiClient, { ApiError } from "@/lib/api-client";
import { hasPermission } from "@/lib/permissions";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const endpoint = "/v1/admin/users";
const paymentStatus: Record<string, string> = { open: panelMessages.supportUsers.open, unknown: panelMessages.supportUsers.unknown, paid: panelMessages.supportUsers.paid, failed: panelMessages.supportUsers.failed, cancelled: panelMessages.supportUsers.cancel, mismatch: panelMessages.supportUsers.mismatch };
const actions = {
  identity: panelMessages.supportUsers.identity, mobile: panelMessages.supportUsers.mobile, logout: panelMessages.supportUsers.logout,
  disable: panelMessages.supportUsers.disable, enable: panelMessages.supportUsers.enable, delete: panelMessages.supportUsers.delete,
};
type Action = keyof typeof actions;
type User = { id: number; first_name: string; last_name: string; phone: string | null; is_active: boolean;
  designer_status: string | null; identifier: string };
type Detail = User & {
  email: string | null; national_id: string | null; addresses: Record<string, string>[];
  orders: { id: number; status: string; total_toman: number }[];
  payments: { order_id: number; status: string; amount_toman: number; tracking_code: string }[];
  reviews: { id: number; body: string; status: string }[];
  messages: { id: number; body: string; order_number: number | null }[];
  notices: string[];
};
type List = { data: User[]; last_page: number };

function AccountAction({ account, action, close, refresh, identity }: {
  account: Detail; action: Action; close: () => void; refresh: () => void; identity: boolean;
}) {
  const panelText = useTranslations("panel.supportUsers");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [phone, setPhone] = useState("");
  const [verified, setVerified] = useState(false);

  async function submit(form: FormData) {
    setBusy(true);
    setError("");
    const data = Object.fromEntries(form);
    if (!data.national_id) delete data.national_id;
    const sending = action === "mobile" && !sent;
    try {
      await apiClient(endpoint + "/" + account.id + "/" + (sending ? "mobile-code" : action), {
        method: "POST", requiresAuth: true, body: JSON.stringify({ ...data, verified, requested: verified }),
      });
      if (sending) setSent(true);
      else refresh();
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 409 ? failure.message : panelText("accountAction"));
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open fullWidth maxWidth="xs" onClose={busy ? undefined : close}>
    <form onSubmit={event => { event.preventDefault(); void submit(new FormData(event.currentTarget)); }}>
      <DialogTitle>{actions[action]}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} pt={1}>
          {action === "identity" && <>
            <TextField name="first_name" label={panelText("name")} defaultValue={account.first_name} required />
            <TextField name="last_name" label={panelText("label")} defaultValue={account.last_name} required />
            {identity && <TextField name="national_id" label={panelText("label2")} defaultValue={account.national_id ?? ""} />}
          </>}
          {action === "mobile" && <>
            <TextField name="phone" label={panelText("label3")} value={phone} required onChange={event => {
              setPhone(event.target.value); setSent(false);
            }} />
            {sent && <TextField name="code" label={panelText("label4")} required />}
          </>}
          {["mobile", "identity"].includes(action) && <FormControlLabel
            control={<Checkbox checked={verified} onChange={event => setVerified(event.target.checked)} required />}
            label={action === "mobile" ? panelText("label5") : panelText("label6")} />}
          {action === "delete" && <Alert severity="warning">{panelText("alert")}</Alert>}
          {["delete", "disable", "identity"].includes(action) && <TextField name="reason" label={panelText("label7")} required multiline />}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>{panelText("cancel")}</Button>
        <Button type="submit" loading={busy} color={action === "delete" ? "error" : "primary"}>
          {action === "mobile" && !sent ? panelText("button") : panelText("approve")}
        </Button>
      </DialogActions>
    </form>
  </Dialog>;
}

export default function SupportUsers() {
  const panelText = useTranslations("panel.supportUsers");
  const { user, loading } = useAuth();
  const allowed = hasPermission(user?.permissions, "panel.users.view");
  const [filter, setFilter] = useState({ q: "", level: "", page: 1 });
  const [list, setList] = useState<List>();
  const [id, setId] = useState(Number(useSearchParams().get("id")));
  const [detail, setDetail] = useState<Detail>();
  const [action, setAction] = useState<Action>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    setError(false);
    setList(undefined);
    setDetail(undefined);
    const query = new URLSearchParams({ ...filter, page: String(filter.page) });
    apiClient<List>(endpoint + "?" + query, { requiresAuth: true })
      .then(result => { if (active) setList(result); }).catch(() => { if (active) setError(true); });
    if (id) apiClient<{ data: Detail }>(endpoint + "/" + id, { requiresAuth: true })
      .then(result => { if (active) setDetail(result.data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [allowed, filter, id, revision]);

  if (loading) return <Typography>{panelText("typography")}</Typography>;
  if (!allowed) return <Alert severity="warning">{panelText("forbidden")}</Alert>;
  const money = (value: number) => value.toLocaleString("fa") + panelText("money");
  const close = () => { setId(0); setDetail(undefined); };
  return <Stack spacing={2}>
    <Typography variant="h5">{panelText("typography2")}</Typography>
    <Stack component="form" direction={{ xs: "column", sm: "row" }} spacing={2} onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setFilter({ q: String(form.get("q")), level: String(form.get("level")), page: 1 });
    }}>
      <TextField name="q" label={panelText("label8")} />
      <TextField select name="level" label={panelText("label9")} defaultValue="" sx={{ minWidth: 140 }}>
        <MenuItem value="">{panelText("all")}</MenuItem><MenuItem value="1">{panelText("menuItem")}</MenuItem><MenuItem value="2">{panelText("menuItem2")}</MenuItem>
      </TextField>
      <Button type="submit" variant="contained">{panelText("search")}</Button>
    </Stack>
    {error && <Alert severity="error">{panelText("alert2")}</Alert>}
    {!list && !error && <Typography>{panelText("typography")}</Typography>}
    {list?.data.length === 0 && <Typography>{panelText("typography3")}</Typography>}
    {list?.data.map(row => <Button key={row.id} variant="outlined" onClick={() => setId(row.id)}>
      {row.first_name} {row.last_name} · {row.phone ?? row.identifier} {panelText("button2")} {row.designer_status === "approved" ? "۲" : "۱"}
      {!row.is_active && panelText("button3")}
    </Button>)}
    {list && list.last_page > 1 && <Pagination count={list.last_page} page={filter.page}
      onChange={(_, page) => setFilter({ ...filter, page })} />}
    <Dialog open={!!id} onClose={close} fullWidth maxWidth="md">
      <DialogTitle>{panelText("dialogTitle")}</DialogTitle>
      <DialogContent>
        {!detail ? <Typography>{error ? panelText("typography4") : panelText("typography")}</Typography> :
          <Stack spacing={2}>
            <Typography>{detail.first_name} {detail.last_name} · {detail.phone} · {detail.email}</Typography>
            {detail.national_id && <Typography>{panelText("label2")} {detail.national_id}</Typography>}
            {hasPermission(user?.permissions, "panel.users.update") && <Stack direction="row" flexWrap="wrap">
              {(Object.keys(actions) as Action[]).filter(key => key !== (detail.is_active ? "enable" : "disable"))
                .map(key => <Button key={key} onClick={() => setAction(key)}>{actions[key]}</Button>)}
            </Stack>}
            <Typography variant="h6">{panelText("typography5")}</Typography>
            {detail.addresses.map((row, i) => <Typography key={i}>{Object.values(row).join("، ")}</Typography>)}
            <Typography variant="h6">{panelText("typography6")}</Typography>
            {detail.orders.map(row => <Button key={row.id} href={"/grdl-pnl/orders/" + row.id + "/"}>
              {row.id} · {statuses[row.status] ?? row.status} · {money(row.total_toman)}
            </Button>)}
            <Typography variant="h6">{panelText("typography7")}</Typography>
            {detail.payments.map((row, i) => <Typography key={i}>{row.order_id} · {money(row.amount_toman)} · {paymentStatus[row.status] ?? row.status} · {row.tracking_code}</Typography>)}
            <Typography variant="h6">{panelText("typography8")}</Typography>
            {detail.reviews.map(row => <Typography key={row.id}>{row.status} · {row.body}</Typography>)}
            <Typography variant="h6">{panelText("typography9")}</Typography>
            {detail.messages.map(row => <Button key={row.id} href={"/grdl-pnl/contact-forms/" + row.id + "/"}>{row.body}</Button>)}
            {detail.notices.map((message, i) => <Typography key={i}>{message}</Typography>)}
          </Stack>}
      </DialogContent>
      <DialogActions><Button onClick={close}>{panelText("close")}</Button></DialogActions>
    </Dialog>
    {action && detail && <AccountAction account={detail} action={action} close={() => setAction(undefined)}
      identity={hasPermission(user?.permissions, "panel.identity.view")} refresh={() => {
        if (action === "delete") close();
        setAction(undefined);
        setRevision(value => value + 1);
      }} />}
  </Stack>;
}