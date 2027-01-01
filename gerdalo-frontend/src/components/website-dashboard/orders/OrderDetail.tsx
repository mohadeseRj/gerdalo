"use client";

import { useEffect, useState } from "react";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, MenuItem, Stack, TableCell, TableRow,
  TextField, Typography, Checkbox, FormControlLabel,
} from "@mui/material";
import { JalaliDatePicker } from "@/components/common/JalaliDatePicker";
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { Link } from "@/i18n/routing";
import apiClient, { ApiError } from "@/lib/api-client";
import { PageUrls } from "@/lib/pages";
import { designBlob } from "@/services/designerWorkflowService";
import { normalizeNumber } from "@/lib/marketplace-format";
import PaymentLinkBox from "./PaymentLinkBox";
import { date, day, endpoint, failure, nextActions, number, plain, statuses } from "./shared";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const REASONS = [panelMessages.orderDetail.rEASONS, panelMessages.orderDetail.rEASONS2, panelMessages.orderDetail.rEASONS3, panelMessages.orderDetail.rEASONS4];
const EVENTS: Record<string, string> = {
  start: panelMessages.orderDetail.start, approve: panelMessages.orderDetail.approve, revise: panelMessages.orderDetail.revise, ship: panelMessages.orderDetail.ship, deliver: panelMessages.orderDetail.deliver,
  back: panelMessages.orderDetail.back, cancel: panelMessages.orderDetail.cancel, revised: panelMessages.orderDetail.revised, refunded: panelMessages.orderDetail.refunded, received: panelMessages.orderDetail.received, not_received: panelMessages.orderDetail.not_received,
  unanswered: panelMessages.orderDetail.unanswered, follow_up: panelMessages.orderDetail.follow_up, note: panelMessages.orderDetail.note, printer: panelMessages.orderDetail.printer,
  address: panelMessages.orderDetail.address, reschedule: panelMessages.orderDetail.reschedule, manual: panelMessages.orderDetail.manual, design_contact: panelMessages.orderDetail.design_contact,
  design_brief: panelMessages.orderDetail.design_brief, design_assign: panelMessages.orderDetail.design_assign, design_reassign: panelMessages.orderDetail.design_reassign,
  design_accept: panelMessages.orderDetail.design_accept, design_reject: panelMessages.orderDetail.design_reject, design_unanswered: panelMessages.orderDetail.design_unanswered,
  design_late: panelMessages.orderDetail.design_late, design_version: panelMessages.orderDetail.design_version, design_changes: panelMessages.orderDetail.design_changes,
  design_client_ok: panelMessages.orderDetail.design_client_ok, design_client_undo: panelMessages.orderDetail.design_client_undo, design_print_ok: panelMessages.orderDetail.design_print_ok,
  design_print_undo: panelMessages.orderDetail.design_print_undo, design_drop: panelMessages.orderDetail.design_drop, design_restore: panelMessages.orderDetail.design_restore,
};
const attempts: Record<string, string> = {
  open: panelMessages.orderDetail.open, unknown: panelMessages.orderDetail.unknown, paid: panelMessages.orderDetail.paid, failed: panelMessages.orderDetail.failed, cancelled: panelMessages.orderDetail.cancel2, mismatch: panelMessages.orderDetail.mismatch,
};
/** Today in Tehran, as a date field writes it. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
const parts: Record<string, string> = {
  production: panelMessages.orderDetail.production, design: panelMessages.orderDetail.design, platform: panelMessages.orderDetail.platform, packaging: panelMessages.orderDetail.packaging, variable: panelMessages.orderDetail.variable,
};

type Page = { page: number; name: string; width_cm: number; height_cm: number };
const stages: Record<string, string> = { contact: panelMessages.orderDetail.contact, coordination: panelMessages.orderDetail.coordination, review: panelMessages.orderDetail.review, approved: panelMessages.orderDetail.approved };
const messengers: Record<string, string> = { telegram: panelMessages.orderDetail.telegram, bale: panelMessages.orderDetail.bale, eitaa: panelMessages.orderDetail.eitaa, rubika: panelMessages.orderDetail.rubika, whatsapp: panelMessages.orderDetail.whatsapp };
type Data = {
  urgent: boolean;
  design: { waits: boolean; stage: string | null; contact: { phone: string; messenger: string; handle: string } | null;
    packs: { name: string; price: number; urgent_fee: number }[] } | null;
  id: number; status: string; total: number; created_at: string; paid_at: string | null; revision_reason: string | null;
  tracking: string | null; shipped_at: string | null; delivered_at: string | null; follow_up: boolean; delivery_answer: string | null;
  slot_full: boolean; has_design: boolean; manual: boolean; link: { url: string; expires_at: string } | null;
  lines: { id: number; label: { name: string; color?: string | null; size?: string | null; model?: string | null }; image: string | null;
    quantity: number; unit: number; original: number; total: number; kind: string; model_name: string | null; pages: Page[] | null }[];
  buyer: { id: number; name: string; phone: string | null };
  recipient: { name: string; phone: string | null };
  address: { province: string | null; city: string | null; address_line: string | null; postal_code: string | null; plate: string | null; unit: string | null };
  delivery: { kind: "post" | "courier"; name: string; from: string | null; to: string | null; date: string | null;
    slot: { key: string; from: string; to: string } | null;
    days: { date: string; closed: boolean; slots: { key: string; from: string; to: string; full: boolean }[] }[] };
  amounts: { packs?: number; urgent?: number; goods: number; original: number; product_discount: number; code_discount: number; shipping: number; payable: number; code: string | null };
  net: Record<string, number>;
  payments: { id: number; gateway: string; amount: number; result: string; tracking: string | null; reference: string | null; duplicate: boolean; at: string }[];
  refund: { status: string; paid: number; fee: number; amount: number; date: string | null; reference: string | null; note: string | null } | null;
  cancel_reason: string | null; cancellable: boolean;
  events: { id: number; type: string; actor: string | null; from: string | null; to: string | null; body: string | null; at: string }[];
  printer_id: number | null;
  printers: { id: number; name: string; phone: string; products: string[]; covers: boolean }[];
  brief: { built_at: string | null; error: string | null; available: boolean };
  can: { update: boolean; approve: boolean; export: boolean; refund: boolean };
};

type Ask = "approve" | "revise" | "ship" | "back" | "start" | "deliver";

export default function OrderDetail({ id }: { id: number }) {
  const panelText = useTranslations("panel.orderDetail");
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [ask, setAsk] = useState<Ask>();
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [link, setLink] = useState<{ url: string; expires_at: string }>();
  const [address, setAddress] = useState<Record<string, string>>();
  const [time, setTime] = useState({ date: "", slot: "" });
  const [cancel, setCancel] = useState<{ reason: string; restock: boolean }>();
  const [refund, setRefund] = useState<{ amount: string; date: string; reference: string; reason: string }>();
  const url = `${endpoint}/${id}`;

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Data>(url, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [url, retry]);

  if (error instanceof ApiError && error.status === 404) return <Alert severity="info">{panelText("alert")}</Alert>;
  if (error || !data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  // The order is read again after every action, so a change by a colleague or the buyer shows at once.
  async function send<T>(path: string, method: "POST" | "PUT", body: unknown, done: string | ((answer: T) => string), after?: () => void) {
    setBusy(true);
    setMessage(undefined);
    try {
      const answer = await apiClient<T>(url + path, { method, requiresAuth: true, body: JSON.stringify(body) });
      setMessage({ ok: true, text: typeof done === "string" ? done : done(answer) });
      after?.();
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setAsk(undefined);
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  function open(next: Ask) {
    setText("");
    setAsk(next);
  }

  function act() {
    const action = ask!;
    void send<{ status: string; brief: boolean | null }>("/actions", "POST", {
      action, from: data!.status, ...(action === "ship" ? { tracking: text.trim() } : { reason: text.trim() }),
    }, answer => answer.brief === false ? panelText("orderDetail") : panelText("orderDetail2", { value: statuses[answer.status] }));
  }

  async function download(path: string, name: string) {
    setMessage(undefined);
    try {
      const href = URL.createObjectURL(await designBlob(`/v1/admin/orders/${id}${path}`));
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = name;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
    }
  }

  async function makeLink() {
    setBusy(true);
    setMessage(undefined);
    try {
      setLink(await apiClient<{ url: string; expires_at: string }>(`${url}/brief/link`, { method: "POST", requiresAuth: true }));
      setRetry(value => value + 1);
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setBusy(false);
    }
  }

  // An order whose design is not approved yet cannot be approved for printing.
  const next = data.can.update && (data.status !== "processing" || (data.can.approve && !data.design?.waits)) ? nextActions[data.status] : undefined;
  const waiting = ["paid", "processing", "needs_revision", "preparing"].includes(data.status);
  const row = (label: string, value: string, strong = false) => <Stack direction="row" justifyContent="space-between" gap={2}>
    <Typography variant="body2" color={strong ? "text.primary" : "text.secondary"} fontWeight={strong ? 700 : 400}>{label}</Typography>
    <Typography variant="body2" fontWeight={strong ? 700 : 400}>{value}</Typography>
  </Stack>;
  const section = (title: string, children: React.ReactNode) => <PanelFormCard>
    <Stack spacing={2}><Typography component="h2" variant="h6">{title}</Typography>{children}</Stack>
  </PanelFormCard>;
  const days = data.delivery.days.filter(item => !item.closed);
  const slots = days.find(item => item.date === time.date)?.slots ?? [];

  return <Stack spacing={3}>
    {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}

    <PanelFormCard>
      <Stack direction="row" flexWrap="wrap" useFlexGap gap={2} alignItems="center" justifyContent="space-between">
        <Box>
          <Typography component="h1" variant="h5">{panelText("typography")} {plain.format(data.id)}</Typography>
          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
            <Chip label={statuses[data.status] ?? data.status} />
            <Typography variant="body2" color="text.secondary">{panelText("submit")} {date(data.created_at)}</Typography>
            {data.manual && <Chip size="small" variant="outlined" label={panelText("label")} />}
            {data.design && <Chip size="small" variant="outlined" label={panelText("label2")} />}
            {data.urgent && <Chip size="small" color="error" label={panelText("label3")} />}
          </Stack>
        </Box>
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
          {next && <Button variant="contained" disabled={busy} onClick={() => open(next.action as Ask)}>{next.label}</Button>}
          {data.status === "processing" && data.can.approve && data.has_design &&
            <Button variant="outlined" disabled={busy} onClick={() => open("revise")}>{panelText("revise")}</Button>}
          {data.can.update && ["processing", "needs_revision", "preparing", "shipped", "delivered"].includes(data.status) &&
            <Button disabled={busy} onClick={() => open("back")}>{panelText("back")}</Button>}
          {data.can.approve && data.cancellable &&
            <Button color="error" disabled={busy} onClick={() => setCancel({ reason: "", restock: false })}>{panelText("cancel")}</Button>}
        </Stack>
      </Stack>
      {data.link && <Box sx={{ mt: 2 }}><PaymentLinkBox url={data.link.url} expires={data.link.expires_at} total={data.total} /></Box>}
      {data.status === "needs_revision" && <Alert severity="info" sx={{ mt: 2 }}>{panelText("alert2")} {data.revision_reason}</Alert>}
      {data.slot_full && <Alert severity="warning" sx={{ mt: 2 }}>{panelText("alert3")}</Alert>}
      {data.follow_up && <Alert severity="warning" sx={{ mt: 2 }}>
        {data.delivery_answer === "no" ? panelText("alert4") : panelText("alert5")} {panelText("alert6")}
      </Alert>}
    </PanelFormCard>

    {data.design && section(panelText("stack"), <>
      {data.design.stage && row(panelText("stack2"), stages[data.design.stage] ?? data.design.stage, true)}
      {data.design.packs.map((pack, index) => <Box key={index}>
        {row(panelText("box"), `${pack.name}${pack.urgent_fee ? panelText("box2") : ""}`)}
      </Box>)}
      {data.design.contact ? <>
        {row(panelText("stack3"), data.design.contact.phone)}
        {row(panelText("stack4"), messengers[data.design.contact.messenger] ?? data.design.contact.messenger)}
        {row(panelText("stack5"), data.design.contact.handle)}
      </> : <Typography variant="body2">{panelText("typography2")}</Typography>}
      {data.design.waits && <Alert severity="info">{panelText("alert7")}</Alert>}
      <Button component={Link} href={PageUrls.WebsiteDashboard.DesignOrder(id)} variant="outlined" sx={{ alignSelf: "flex-start" }}>{panelText("button")}</Button>
    </>)}

    {section(panelText("stack6"), <>
      {data.lines.map(line => <Stack key={line.id} spacing={1.5}>
        <Stack direction="row" gap={2} alignItems="center">
          {line.image && <Box component="img" src={line.image} alt={line.label.name} sx={{ width: 56, height: 56, objectFit: "cover", borderRadius: 1 }} />}
          <Box>
            <Typography fontWeight={700}>{line.label.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {[line.label.color, line.label.size, line.label.model].filter(Boolean).join(" · ")} {panelText("typography3")} {number.format(line.quantity)} ·{" "}
              {line.kind === "pack" ? panelText("label2") : line.kind === "custom" ? panelText("typography4") : line.kind === "ready" ? panelText("typography5") : panelText("typography6")}
            </Typography>
          </Box>
        </Stack>
        {line.pages === null && line.kind === "pack" && <Alert severity="info">{panelText("alert8")}</Alert>}
        {line.pages === null && line.kind !== "pack" && <Alert severity="error">{panelText("alert9")}</Alert>}
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)" } }}>
          {line.pages?.map(page => <Stack key={page.page} spacing={1} alignItems="flex-start">
            <Typography variant="body2">{page.name} {panelText("typography7")} {number.format(page.width_cm)} {panelText("typography8")} {number.format(page.height_cm)} {panelText("typography9")}</Typography>
            <Stack direction="row" gap={1} flexWrap="wrap">
              <Picture path={`/v1/admin/orders/${id}/lines/${line.id}/${page.page}/preview`} alt={panelText("alt", { name: page.name })} />
              <Picture path={`/v1/admin/orders/${id}/lines/${line.id}/${page.page}/file`} alt={panelText("alt2", { name: page.name })} />
            </Stack>
            <Button size="small" onClick={() => void download(`/lines/${line.id}/${page.page}/file`, `order-${id}-${line.id}-${page.page}.png`)}>{panelText("button2")}</Button>
          </Stack>)}
        </Box>
        <Divider />
      </Stack>)}

      <Typography component="h3" fontWeight={700}>{panelText("typography10")}</Typography>
      <TextField select label={panelText("label4")} value={data.printer_id ?? ""} disabled={busy || !data.can.update} size="small" sx={{ maxWidth: 420 }}
        onChange={event => void send("/printer", "PUT", { printer_id: event.target.value === "" ? null : Number(event.target.value) }, panelText("onChange"))}>
        <MenuItem value="">{panelText("menuItem")}</MenuItem>
        {data.printers.map(printer => <MenuItem key={printer.id} value={printer.id}>{printer.name}</MenuItem>)}
      </TextField>
      {!data.printers.length && <Typography variant="body2" color="text.secondary">{panelText("typography11")}</Typography>}
      {data.printers.map(printer => <Typography key={printer.id} variant="body2" color="text.secondary">
        {printer.name} (<bdi>{printer.phone}</bdi>): {printer.products.join("، ") || "—"}{printer.covers ? "" : panelText("typography12")}
      </Typography>)}
      {!data.brief.available ? <Typography variant="body2" color="text.secondary">{panelText("typography13")}</Typography> : <>
        {data.brief.error && <Alert severity="error">{panelText("alert10")}</Alert>}
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
          {data.brief.built_at && data.can.export && <>
            <Button variant="outlined" onClick={() => void download("/brief", `gerdalo-brief-${id}.pdf`)}>{panelText("button3")}</Button>
            <Button variant="outlined" disabled={busy} onClick={() => void makeLink()}>{panelText("button4")}</Button>
          </>}
          {data.can.update && <Button disabled={busy}
            onClick={() => void send<{ built: boolean }>("/brief", "POST", {}, answer => answer.built ? panelText("onClick") : panelText("alert10"))}>{panelText("button5")}</Button>}
        </Stack>
        {link && <Alert severity="success" action={<Button onClick={() => void navigator.clipboard.writeText(link.url)}>{panelText("action")}</Button>}>

         {panelText("alert11")} {date(link.expires_at)} {panelText("alert12")}<br /><bdi style={{ overflowWrap: "anywhere" }}>{link.url}</bdi>
        </Alert>}
      </>}
    </>)}

    {section(panelText("stack7"), <>
      {row(panelText("stack8"), `${data.buyer.name}${data.buyer.phone ? ` · ${data.buyer.phone}` : ""}`)}
      {row(panelText("stack9"), `${data.recipient.name}${data.recipient.phone ? ` · ${data.recipient.phone}` : ""}`)}
      {row(panelText("stack10"), [data.address.province, data.address.city, data.address.address_line,
        data.address.plate && panelText("stack11", { plate: data.address.plate }), data.address.unit && panelText("stack12", { unit: data.address.unit }),
        data.address.postal_code && panelText("stack13", { value: data.address.postal_code })].filter(Boolean).join("، "))}
      {row(panelText("stack14"), data.delivery.name)}
      {data.delivery.kind === "courier" && data.delivery.date
        ? row(panelText("stack15"), panelText("stack16", { date: day(data.delivery.date), from2: data.delivery.slot?.from ?? "", to3: data.delivery.slot?.to ?? "" }))
        : data.delivery.from && data.delivery.to && row(panelText("stack17"), panelText("stack18", { from: day(data.delivery.from), to2: day(data.delivery.to) }))}
      {data.tracking && row(panelText("stack19"), data.tracking)}
      {data.shipped_at && row(panelText("stack20"), date(data.shipped_at))}
      {data.delivered_at && row(panelText("stack21"), date(data.delivered_at))}
      {data.can.update && waiting && <Button sx={{ alignSelf: "flex-start" }} onClick={() => setAddress({
        recipient_name: data.recipient.name, recipient_phone: data.recipient.phone ?? "", address_line: data.address.address_line ?? "",
        postal_code: data.address.postal_code ?? "", plate: data.address.plate ?? "", unit: data.address.unit ?? "",
      })}>{panelText("button6")}</Button>}
      {data.can.update && days.length > 0 && <Stack direction={{ xs: "column", sm: "row" }} gap={1} alignItems={{ sm: "center" }}>
        <TextField select size="small" label={panelText("label5")} sx={{ minWidth: 180 }} value={time.date} onChange={event => setTime({ date: event.target.value, slot: "" })}>
          {days.map(item => <MenuItem key={item.date} value={item.date}>{day(item.date)}</MenuItem>)}
        </TextField>
        <TextField select size="small" label={panelText("label6")} sx={{ minWidth: 180 }} value={time.slot} disabled={!time.date}
          onChange={event => setTime({ ...time, slot: event.target.value })}>
          {slots.map(slot => <MenuItem key={slot.key} value={slot.key} disabled={slot.full}>{slot.from} {panelText("alert11")} {slot.to}{slot.full ? panelText("menuItem2") : ""}</MenuItem>)}
        </TextField>
        <Button variant="outlined" disabled={busy || !time.slot}
          onClick={() => void send("/courier", "PUT", time, panelText("onClick2"), () => setTime({ date: "", slot: "" }))}>{panelText("button7")}</Button>
      </Stack>}
    </>)}

    {section(panelText("stack22"), <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
      <Stack spacing={1}>
        <Typography component="h3" fontWeight={700}>{panelText("typography14")}</Typography>
        {data.lines.map(line => <Box key={line.id}>{row(`${line.label.name} × ${number.format(line.quantity)}`, number.format(line.original))}</Box>)}
        {data.amounts.product_discount > 0 && row(panelText("stack23"), `−${number.format(data.amounts.product_discount)}`)}
        {data.amounts.code_discount > 0 && row(panelText("stack24", { code: data.amounts.code ?? "" }), `−${number.format(data.amounts.code_discount)}`)}
        {!!data.amounts.packs && row(panelText("stack25"), number.format(data.amounts.packs))}
        {!!data.amounts.urgent && row(panelText("stack26"), number.format(data.amounts.urgent))}
        {row(panelText("stack20"), number.format(data.amounts.shipping ?? 0))}
        <Divider />
        {row(panelText("stack27"), number.format(data.amounts.payable), true)}
      </Stack>
      <Stack spacing={1}>
        <Typography component="h3" fontWeight={700}>{panelText("typography15")}</Typography>
        {Object.entries(parts).map(([key, label]) => <Box key={key}>{row(label, number.format(data.net[key] ?? 0))}</Box>)}
      </Stack>
    </Box>)}

    {section(panelText("stack28"), <>
      {!data.payments.length ? <Typography variant="body2">{panelText("typography16")}</Typography>
        : <PanelTable label={panelText("label7")} columns={[panelText("columns"), panelText("columns2"), panelText("columns3"), panelText("columns4"), panelText("columns5")]}>
          {data.payments.map(payment => <TableRow key={payment.id}>
            <TableCell>{payment.gateway}</TableCell>
            <TableCell>{number.format(payment.amount)}</TableCell>
            <TableCell>{attempts[payment.result] ?? payment.result}{payment.duplicate ? panelText("tableCell") : ""}</TableCell>
            <TableCell><bdi>{payment.reference ?? "—"}</bdi>{payment.tracking && <> / <bdi>{payment.tracking}</bdi></>}</TableCell>
            <TableCell>{date(payment.at)}</TableCell>
          </TableRow>)}
        </PanelTable>}
      {data.cancel_reason && <Typography variant="body2">{panelText("typography17")} {data.cancel_reason}</Typography>}
      {data.refund && <Stack spacing={1}>
        <Alert severity={data.refund.status === "refunded" ? "success" : "warning"}>{statuses[data.refund.status]}: {number.format(data.refund.amount)} {panelText("toman")}</Alert>
        {row(panelText("stack29"), number.format(data.refund.paid))}
        {row(panelText("stack30"), number.format(data.refund.fee))}
        {data.refund.date && row(panelText("stack31"), day(data.refund.date))}
        {data.refund.reference && row(panelText("stack32"), data.refund.reference)}
        {data.refund.note && row(panelText("stack33"), data.refund.note)}
        {data.refund.status === "refund_due" && data.can.refund && <Button variant="contained" sx={{ alignSelf: "flex-start" }} disabled={busy}
          onClick={() => setRefund({ amount: String(data.refund!.amount), date: today(), reference: "", reason: "" })}>{panelText("refunded")}</Button>}
      </Stack>}
    </>)}

    {section(panelText("stack34"), <>
      <Typography variant="body2" color="text.secondary">{panelText("typography18")}</Typography>
      {data.events.filter(event => event.type === "note" || event.type === "follow_up").map(event => <Box key={event.id}>
        <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{event.body}</Typography>
        <Typography variant="caption" color="text.secondary">{event.actor} · {date(event.at)}</Typography>
      </Box>)}
      {data.can.update && <>
        <TextField label={panelText("label8")} multiline minRows={2} value={note} onChange={event => setNote(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
          <Button variant="outlined" disabled={busy || !note.trim()} onClick={() => void send("/notes", "POST", { body: note }, panelText("onClick3"), () => setNote(""))}>{panelText("button8")}</Button>
          {data.follow_up && <Button variant="outlined" disabled={busy || !note.trim()}
            onClick={() => void send("/follow-up", "POST", { body: note }, panelText("onClick4"), () => setNote(""))}>{panelText("button9")}</Button>}
        </Stack>
      </>}
    </>)}

    {section(panelText("stack35"), !data.events.length ? <Typography variant="body2">{panelText("typography19")}</Typography> : <>
      {data.events.map(event => <Box key={event.id}>
        <Typography variant="body2">
          {EVENTS[event.type] ?? event.type}{event.from && event.to ? `: ${statuses[event.from]} ← ${statuses[event.to]}` : ""}
          {event.body && !["note", "follow_up"].includes(event.type) ? ` — ${event.body}` : ""}
        </Typography>
        <Typography variant="caption" color="text.secondary">{event.actor ?? panelText("typography20")} · {date(event.at)}</Typography>
      </Box>)}
    </>)}

    <PanelConfirmDialog open={ask === "start" || ask === "approve" || ask === "deliver"} busy={busy} cancel={panelText("cancel2")}
      title={ask === "approve" ? panelText("approve") : ask === "start" ? panelText("start") : panelText("deliver")}
      confirm={ask === "approve" ? panelText("approve") : ask === "start" ? panelText("start") : panelText("confirm")}
      description={ask === "approve" ? panelText("description")
        : ask === "start" ? panelText("description2") : panelText("description3")}
      onCancel={() => setAsk(undefined)} onConfirm={act} />

    <Dialog open={ask === "revise" || ask === "ship" || ask === "back"} onClose={() => { if (!busy) setAsk(undefined); }} fullWidth maxWidth="sm">
      <DialogTitle>{ask === "revise" ? panelText("revise") : ask === "ship" ? panelText("ship") : panelText("back")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {ask === "revise" && <>
            <Typography variant="body2">{panelText("typography21")}</Typography>
            <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
              {REASONS.map(reason => <Chip key={reason} label={reason} onClick={() => setText(reason)} color={text === reason ? "primary" : "default"} />)}
            </Stack>
          </>}
          {ask === "ship" && <Typography variant="body2">{panelText("typography22")}
            {data.delivery.kind === "courier" && data.delivery.date ? panelText("typography23", { date: day(data.delivery.date), from2: data.delivery.slot?.from ?? "", to3: data.delivery.slot?.to ?? "" }) : ""}</Typography>}
          {(ask !== "ship" || data.delivery.kind === "post") && <TextField autoFocus required value={text} multiline={ask !== "ship"}
            label={ask === "ship" ? panelText("stack19") : panelText("label9")} onChange={event => setText(event.target.value)}
            slotProps={{ htmlInput: { maxLength: ask === "ship" ? 100 : 500 } }} />}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setAsk(undefined)}>{panelText("cancel2")}</Button>
        <Button variant="contained" disabled={busy || (!text.trim() && !(ask === "ship" && data.delivery.kind === "courier"))} onClick={act}>{panelText("submit")}</Button>
      </DialogActions>
    </Dialog>

    <Dialog open={!!cancel} onClose={() => { if (!busy) setCancel(undefined); }} fullWidth maxWidth="sm">
      <DialogTitle>{panelText("cancel")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">{panelText("typography24")}</Typography>
          <TextField autoFocus required multiline label={panelText("label9")} value={cancel?.reason ?? ""} slotProps={{ htmlInput: { maxLength: 500 } }}
            onChange={event => setCancel({ ...cancel!, reason: event.target.value })} />
          {data.status === "preparing" && <FormControlLabel label={panelText("label10")}
            control={<Checkbox checked={cancel?.restock ?? false} onChange={event => setCancel({ ...cancel!, restock: event.target.checked })} />} />}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setCancel(undefined)}>{panelText("cancel2")}</Button>
        <Button variant="contained" color="error" disabled={busy || !cancel?.reason.trim()} onClick={() => void send("/cancel", "POST",
          { from: data.status, ...cancel }, panelText("onClick5"), () => setCancel(undefined))}>{panelText("cancel")}</Button>
      </DialogActions>
    </Dialog>

    <Dialog open={!!refund} onClose={() => { if (!busy) setRefund(undefined); }} fullWidth maxWidth="sm">
      <DialogTitle>{panelText("refunded")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">{panelText("typography25")} {number.format(data.refund?.amount ?? 0)} {panelText("typography26")} {number.format(data.refund?.paid ?? 0)} {panelText("typography27")}</Typography>
          <TextField required label={panelText("label11")} value={refund?.amount ?? ""} slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }}
            onChange={event => setRefund({ ...refund!, amount: normalizeNumber(event.target.value).replace(/\D/g, "") })} />
          <JalaliDatePicker label={panelText("label12")} size="medium" value={refund?.date ?? ""} maxDate={today()} disabled={busy}
            onChange={date => setRefund({ ...refund!, date })} />
          <TextField required label={panelText("label13")} value={refund?.reference ?? ""} slotProps={{ htmlInput: { maxLength: 100, dir: "ltr" } }}
            onChange={event => setRefund({ ...refund!, reference: event.target.value })} />
          {Number(refund?.amount) !== data.refund?.amount && <TextField required label={panelText("stack33")} value={refund?.reason ?? ""}
            slotProps={{ htmlInput: { maxLength: 500 } }} onChange={event => setRefund({ ...refund!, reason: event.target.value })} />}
          {message && !message.ok && <Alert severity="error">{message.text}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setRefund(undefined)}>{panelText("cancel2")}</Button>
        <Button variant="contained" disabled={busy || !Number(refund?.amount) || !refund?.date || refund.date > today() || !refund.reference.trim()
          || (Number(refund.amount) !== data.refund?.amount && !refund.reason.trim())}
          onClick={() => void send("/refund", "POST", { ...refund, amount: Number(refund!.amount) }, panelText("onClick6"), () => setRefund(undefined))}>{panelText("submit")}</Button>
      </DialogActions>
    </Dialog>

    <Dialog open={!!address} onClose={() => { if (!busy) setAddress(undefined); }} fullWidth maxWidth="sm">
      <DialogTitle>{panelText("dialogTitle")} {data.address.city}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">{panelText("typography28")}</Typography>
          {[["recipient_name", panelText("stack36")], ["recipient_phone", panelText("stack37")], ["address_line", panelText("stack10")], ["postal_code", panelText("stack38")], ["plate", panelText("stack39")], ["unit", panelText("stack40")]].map(([key, label]) =>
            <TextField key={key} label={label} value={address?.[key] ?? ""} onChange={event => setAddress({ ...address, [key]: event.target.value })} />)}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setAddress(undefined)}>{panelText("cancel2")}</Button>
        <Button variant="contained" disabled={busy} onClick={() => void send("/address", "PUT", address, panelText("onClick7"), () => setAddress(undefined))}>{panelText("submit")}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}

/** A private picture of the order; it is fetched with the signed-in token. */
function Picture({ path, alt }: { path: string; alt: string }) {
  const panelText = useTranslations("panel.orderDetail");
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let href = "";
    setSource("");
    setFailed(false);
    designBlob(path, abort.signal).then(blob => {
      if (abort.signal.aborted) return;
      href = URL.createObjectURL(blob);
      setSource(href);
    }).catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => { abort.abort(); if (href) URL.revokeObjectURL(href); };
  }, [path]);

  if (failed) return <Typography variant="body2" color="error">{alt}{panelText("typography29")}</Typography>;
  if (!source) return <Typography role="status" variant="body2">{panelText("typography30")}</Typography>;
  return <Box component="img" src={source} alt={alt}
    sx={{ width: 160, height: 160, objectFit: "contain", border: 1, borderColor: "divider", borderRadius: 2 }} />;
}
