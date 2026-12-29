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

const REASONS = ["نوشته بیرون از کادر است", "کیفیت تصویر برای چاپ کافی نیست", "طرح بخشی از محل چاپ را می‌پوشاند", "محتوای طرح قابل چاپ نیست"];
const EVENTS: Record<string, string> = {
  start: "شروع بررسی", approve: "تأیید برای چاپ", revise: "نیاز به اصلاح طرح", ship: "ثبت ارسال", deliver: "ثبت تحویل",
  back: "برگشت وضعیت", cancel: "لغو سفارش", revised: "ارسال دوبارهٔ طرح توسط مشتری", refunded: "ثبت بازگشت وجه", received: "مشتری تحویل را تأیید کرد", not_received: "مشتری گفت بسته نرسیده",
  unanswered: "پرسش تحویل بی‌پاسخ ماند", follow_up: "نتیجهٔ پیگیری", note: "یادداشت", printer: "تغییر چاپخانه",
  address: "اصلاح آدرس", reschedule: "زمان تازهٔ پیک", manual: "ثبت دستی سفارش", design_contact: "ثبت اطلاعات تماس طرح",
  design_brief: "ثبت توضیح طرح", design_assign: "ارجاع به طراح", design_reassign: "واگذاری به طراح دیگر",
  design_accept: "پذیرش کار توسط طراح", design_reject: "رد کار توسط طراح", design_unanswered: "بی‌پاسخ ماندن کار",
  design_late: "گذشتن مهلت طراح", design_version: "نسخهٔ تازهٔ طرح", design_changes: "درخواست تغییر طرح",
  design_client_ok: "تأیید مشتری", design_client_undo: "برداشتن تأیید مشتری", design_print_ok: "تأیید مناسب بودن برای چاپ",
  design_print_undo: "برداشتن تأیید چاپ", design_drop: "کنار گذاشتن بخشی از طراحی", design_restore: "بازگرداندن بخش طراحی",
};
const attempts: Record<string, string> = {
  open: "باز", unknown: "نامشخص", paid: "موفق", failed: "ناموفق", cancelled: "انصراف", mismatch: "مغایرت مبلغ",
};
/** Today in Tehran, as a date field writes it. */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
const parts: Record<string, string> = {
  production: "تولید", design: "طراحی", platform: "پلتفرم", packaging: "بسته‌بندی", variable: "مالیات و درگاه",
};

type Page = { page: number; name: string; width_cm: number; height_cm: number };
const stages: Record<string, string> = { contact: "در انتظار تکمیل اطلاعات تماس", coordination: "هماهنگی و طراحی", review: "بررسی طرح اختصاصی", approved: "پس از تأیید و ممیزی" };
const messengers: Record<string, string> = { telegram: "تلگرام", bale: "بله", eitaa: "ایتا", rubika: "روبیکا", whatsapp: "واتساپ" };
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

  if (error instanceof ApiError && error.status === 404) return <Alert severity="info">این سفارش پیدا نشد.</Alert>;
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
    }, answer => answer.brief === false ? "سفارش تأیید شد، ولی بریف ساخته نشد. «ساخت دوباره» را بزنید." : `وضعیت سفارش: ${statuses[answer.status]}`);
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
          <Typography component="h1" variant="h5">سفارش {plain.format(data.id)}</Typography>
          <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
            <Chip label={statuses[data.status] ?? data.status} />
            <Typography variant="body2" color="text.secondary">ثبت {date(data.created_at)}</Typography>
            {data.manual && <Chip size="small" variant="outlined" label="ثبت دستی" />}
            {data.design && <Chip size="small" variant="outlined" label="طراحی اختصاصی" />}
            {data.urgent && <Chip size="small" color="error" label="فوری" />}
          </Stack>
        </Box>
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
          {next && <Button variant="contained" disabled={busy} onClick={() => open(next.action as Ask)}>{next.label}</Button>}
          {data.status === "processing" && data.can.approve && data.has_design &&
            <Button variant="outlined" disabled={busy} onClick={() => open("revise")}>نیاز به اصلاح طرح</Button>}
          {data.can.update && ["processing", "needs_revision", "preparing", "shipped", "delivered"].includes(data.status) &&
            <Button disabled={busy} onClick={() => open("back")}>برگشت وضعیت</Button>}
          {data.can.approve && data.cancellable &&
            <Button color="error" disabled={busy} onClick={() => setCancel({ reason: "", restock: false })}>لغو سفارش</Button>}
        </Stack>
      </Stack>
      {data.link && <Box sx={{ mt: 2 }}><PaymentLinkBox url={data.link.url} expires={data.link.expires_at} total={data.total} /></Box>}
      {data.status === "needs_revision" && <Alert severity="info" sx={{ mt: 2 }}>در انتظار اصلاح مشتری. دلیل: {data.revision_reason}</Alert>}
      {data.slot_full && <Alert severity="warning" sx={{ mt: 2 }}>بازهٔ پیک این سفارش پر شده است. با مشتری هماهنگ کنید و زمان تازه را در «ارسال» ثبت کنید.</Alert>}
      {data.follow_up && <Alert severity="warning" sx={{ mt: 2 }}>
        {data.delivery_answer === "no" ? "مشتری گفته بسته نرسیده است." : "مشتری به پرسش تحویل پاسخ نداده است."} پس از پیگیری، «تحویل شد» را بزنید یا نتیجه را در یادداشت‌ها ثبت کنید.
      </Alert>}
    </PanelFormCard>

    {data.design && section("طرح اختصاصی", <>
      {data.design.stage && row("مرحلهٔ طراحی", stages[data.design.stage] ?? data.design.stage, true)}
      {data.design.packs.map((pack, index) => <Box key={index}>
        {row("پک", `${pack.name}${pack.urgent_fee ? " · فوری" : ""}`)}
      </Box>)}
      {data.design.contact ? <>
        {row("شمارهٔ هماهنگی", data.design.contact.phone)}
        {row("پیام‌رسان", messengers[data.design.contact.messenger] ?? data.design.contact.messenger)}
        {row("شناسه", data.design.contact.handle)}
      </> : <Typography variant="body2">خریدار هنوز اطلاعات تماس را ثبت نکرده است.</Typography>}
      {data.design.waits && <Alert severity="info">تا طرح اختصاصی تأیید نشود، «تأیید برای چاپ» انجام نمی‌شود و سفارش «در حال پردازش» می‌ماند.</Alert>}
      <Button component={Link} href={PageUrls.WebsiteDashboard.DesignOrder(id)} variant="outlined" sx={{ alignSelf: "flex-start" }}>پروندهٔ طراحی</Button>
    </>)}

    {section("کالاها و فایل چاپ", <>
      {data.lines.map(line => <Stack key={line.id} spacing={1.5}>
        <Stack direction="row" gap={2} alignItems="center">
          {line.image && <Box component="img" src={line.image} alt={line.label.name} sx={{ width: 56, height: 56, objectFit: "cover", borderRadius: 1 }} />}
          <Box>
            <Typography fontWeight={700}>{line.label.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {[line.label.color, line.label.size, line.label.model].filter(Boolean).join(" · ")} · تعداد {number.format(line.quantity)} ·{" "}
              {line.kind === "pack" ? "طراحی اختصاصی" : line.kind === "custom" ? "طرح شخصی" : line.kind === "ready" ? "محصول آماده" : "بدون چاپ"}
            </Typography>
          </Box>
        </Stack>
        {line.pages === null && line.kind === "pack" && <Alert severity="info">فایل‌های چاپ پس از تأیید طرح ساخته می‌شوند.</Alert>}
        {line.pages === null && line.kind !== "pack" && <Alert severity="error">فایل‌های چاپ این کالا هنوز آماده نیستند. صفحه را دوباره باز کنید.</Alert>}
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, 1fr)" } }}>
          {line.pages?.map(page => <Stack key={page.page} spacing={1} alignItems="flex-start">
            <Typography variant="body2">{page.name} — عرض {number.format(page.width_cm)} × ارتفاع {number.format(page.height_cm)} سانتی‌متر</Typography>
            <Stack direction="row" gap={1} flexWrap="wrap">
              <Picture path={`/v1/admin/orders/${id}/lines/${line.id}/${page.page}/preview`} alt={`پیش‌نمایش ${page.name}`} />
              <Picture path={`/v1/admin/orders/${id}/lines/${line.id}/${page.page}/file`} alt={`فایل چاپ ${page.name}`} />
            </Stack>
            <Button size="small" onClick={() => void download(`/lines/${line.id}/${page.page}/file`, `order-${id}-${line.id}-${page.page}.png`)}>دانلود فایل چاپ</Button>
          </Stack>)}
        </Box>
        <Divider />
      </Stack>)}

      <Typography component="h3" fontWeight={700}>چاپخانه و بریف</Typography>
      <TextField select label="چاپخانه" value={data.printer_id ?? ""} disabled={busy || !data.can.update} size="small" sx={{ maxWidth: 420 }}
        onChange={event => void send("/printer", "PUT", { printer_id: event.target.value === "" ? null : Number(event.target.value) }, "چاپخانه ثبت شد.")}>
        <MenuItem value="">تعیین نشده</MenuItem>
        {data.printers.map(printer => <MenuItem key={printer.id} value={printer.id}>{printer.name}</MenuItem>)}
      </TextField>
      {!data.printers.length && <Typography variant="body2" color="text.secondary">چاپخانه‌ای ثبت نشده است.</Typography>}
      {data.printers.map(printer => <Typography key={printer.id} variant="body2" color="text.secondary">
        {printer.name} (<bdi>{printer.phone}</bdi>): {printer.products.join("، ") || "—"}{printer.covers ? "" : " — همهٔ کالاهای این سفارش را چاپ نمی‌کند"}
      </Typography>)}
      {!data.brief.available ? <Typography variant="body2" color="text.secondary">بریف پس از «تأیید برای چاپ» ساخته می‌شود.</Typography> : <>
        {data.brief.error && <Alert severity="error">بریف ساخته نشد.</Alert>}
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
          {data.brief.built_at && data.can.export && <>
            <Button variant="outlined" onClick={() => void download("/brief", `gerdalo-brief-${id}.pdf`)}>دانلود بریف</Button>
            <Button variant="outlined" disabled={busy} onClick={() => void makeLink()}>لینک ۷ روزه برای چاپخانه</Button>
          </>}
          {data.can.update && <Button disabled={busy}
            onClick={() => void send<{ built: boolean }>("/brief", "POST", {}, answer => answer.built ? "بریف ساخته شد." : "بریف ساخته نشد.")}>ساخت دوباره</Button>}
        </Stack>
        {link && <Alert severity="success" action={<Button onClick={() => void navigator.clipboard.writeText(link.url)}>کپی</Button>}>
          تا {date(link.expires_at)} باز می‌شود:<br /><bdi style={{ overflowWrap: "anywhere" }}>{link.url}</bdi>
        </Alert>}
      </>}
    </>)}

    {section("خریدار، گیرنده و ارسال", <>
      {row("خریدار", `${data.buyer.name}${data.buyer.phone ? ` · ${data.buyer.phone}` : ""}`)}
      {row("گیرنده", `${data.recipient.name}${data.recipient.phone ? ` · ${data.recipient.phone}` : ""}`)}
      {row("آدرس", [data.address.province, data.address.city, data.address.address_line,
        data.address.plate && `پلاک ${data.address.plate}`, data.address.unit && `واحد ${data.address.unit}`,
        data.address.postal_code && `کد پستی ${data.address.postal_code}`].filter(Boolean).join("، "))}
      {row("روش ارسال", data.delivery.name)}
      {data.delivery.kind === "courier" && data.delivery.date
        ? row("روز و بازهٔ پیک", `${day(data.delivery.date)}، ${data.delivery.slot?.from} تا ${data.delivery.slot?.to}`)
        : data.delivery.from && data.delivery.to && row("زمان تحویل", `${day(data.delivery.from)} تا ${day(data.delivery.to)}`)}
      {data.tracking && row("کد رهگیری", data.tracking)}
      {data.shipped_at && row("ارسال", date(data.shipped_at))}
      {data.delivered_at && row("تحویل", date(data.delivered_at))}
      {data.can.update && waiting && <Button sx={{ alignSelf: "flex-start" }} onClick={() => setAddress({
        recipient_name: data.recipient.name, recipient_phone: data.recipient.phone ?? "", address_line: data.address.address_line ?? "",
        postal_code: data.address.postal_code ?? "", plate: data.address.plate ?? "", unit: data.address.unit ?? "",
      })}>اصلاح آدرس در همین شهر</Button>}
      {data.can.update && days.length > 0 && <Stack direction={{ xs: "column", sm: "row" }} gap={1} alignItems={{ sm: "center" }}>
        <TextField select size="small" label="روز تازه" sx={{ minWidth: 180 }} value={time.date} onChange={event => setTime({ date: event.target.value, slot: "" })}>
          {days.map(item => <MenuItem key={item.date} value={item.date}>{day(item.date)}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="بازهٔ تازه" sx={{ minWidth: 180 }} value={time.slot} disabled={!time.date}
          onChange={event => setTime({ ...time, slot: event.target.value })}>
          {slots.map(slot => <MenuItem key={slot.key} value={slot.key} disabled={slot.full}>{slot.from} تا {slot.to}{slot.full ? " (پر)" : ""}</MenuItem>)}
        </TextField>
        <Button variant="outlined" disabled={busy || !time.slot}
          onClick={() => void send("/courier", "PUT", time, "زمان تازهٔ پیک ثبت شد.", () => setTime({ date: "", slot: "" }))}>ثبت زمان تازه</Button>
      </Stack>}
    </>)}

    {section("ریز مبلغ", <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
      <Stack spacing={1}>
        <Typography component="h3" fontWeight={700}>آنچه خریدار دیده</Typography>
        {data.lines.map(line => <Box key={line.id}>{row(`${line.label.name} × ${number.format(line.quantity)}`, number.format(line.original))}</Box>)}
        {data.amounts.product_discount > 0 && row("تخفیف محصول", `−${number.format(data.amounts.product_discount)}`)}
        {data.amounts.code_discount > 0 && row(`کد تخفیف ${data.amounts.code ?? ""}`, `−${number.format(data.amounts.code_discount)}`)}
        {!!data.amounts.packs && row("پک طراحی", number.format(data.amounts.packs))}
        {!!data.amounts.urgent && row("فوریت", number.format(data.amounts.urgent))}
        {row("ارسال", number.format(data.amounts.shipping ?? 0))}
        <Divider />
        {row("جمع پرداختی (تومان)", number.format(data.amounts.payable), true)}
      </Stack>
      <Stack spacing={1}>
        <Typography component="h3" fontWeight={700}>مبالغ خالص (پیش از تخفیف)</Typography>
        {Object.entries(parts).map(([key, label]) => <Box key={key}>{row(label, number.format(data.net[key] ?? 0))}</Box>)}
      </Stack>
    </Box>)}

    {section("پرداخت و بازگشت وجه", <>
      {!data.payments.length ? <Typography variant="body2">تلاش پرداختی ندارد.</Typography>
        : <PanelTable label="تلاش‌های پرداخت" columns={["درگاه", "مبلغ (تومان)", "نتیجه", "شمارهٔ تراکنش و پیگیری", "زمان"]}>
          {data.payments.map(payment => <TableRow key={payment.id}>
            <TableCell>{payment.gateway}</TableCell>
            <TableCell>{number.format(payment.amount)}</TableCell>
            <TableCell>{attempts[payment.result] ?? payment.result}{payment.duplicate ? " (تکراری)" : ""}</TableCell>
            <TableCell><bdi>{payment.reference ?? "—"}</bdi>{payment.tracking && <> / <bdi>{payment.tracking}</bdi></>}</TableCell>
            <TableCell>{date(payment.at)}</TableCell>
          </TableRow>)}
        </PanelTable>}
      {data.cancel_reason && <Typography variant="body2">دلیل لغو: {data.cancel_reason}</Typography>}
      {data.refund && <Stack spacing={1}>
        <Alert severity={data.refund.status === "refunded" ? "success" : "warning"}>{statuses[data.refund.status]}: {number.format(data.refund.amount)} تومان</Alert>
        {row("مبلغ پرداختی (تومان)", number.format(data.refund.paid))}
        {row("هزینهٔ لغو (تومان)", number.format(data.refund.fee))}
        {data.refund.date && row("تاریخ واریز", day(data.refund.date))}
        {data.refund.reference && row("شمارهٔ پیگیری واریز", data.refund.reference)}
        {data.refund.note && row("دلیل تغییر مبلغ", data.refund.note)}
        {data.refund.status === "refund_due" && data.can.refund && <Button variant="contained" sx={{ alignSelf: "flex-start" }} disabled={busy}
          onClick={() => setRefund({ amount: String(data.refund!.amount), date: today(), reference: "", reason: "" })}>ثبت بازگشت وجه</Button>}
      </Stack>}
    </>)}

    {section("یادداشت داخلی تیم", <>
      <Typography variant="body2" color="text.secondary">مشتری این یادداشت‌ها را نمی‌بیند.</Typography>
      {data.events.filter(event => event.type === "note" || event.type === "follow_up").map(event => <Box key={event.id}>
        <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{event.body}</Typography>
        <Typography variant="caption" color="text.secondary">{event.actor} · {date(event.at)}</Typography>
      </Box>)}
      {data.can.update && <>
        <TextField label="یادداشت تازه" multiline minRows={2} value={note} onChange={event => setNote(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
        <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
          <Button variant="outlined" disabled={busy || !note.trim()} onClick={() => void send("/notes", "POST", { body: note }, "یادداشت ثبت شد.", () => setNote(""))}>ثبت یادداشت</Button>
          {data.follow_up && <Button variant="outlined" disabled={busy || !note.trim()}
            onClick={() => void send("/follow-up", "POST", { body: note }, "نتیجهٔ پیگیری ثبت شد.", () => setNote(""))}>ثبت نتیجهٔ پیگیری</Button>}
        </Stack>
      </>}
    </>)}

    {section("سابقه", !data.events.length ? <Typography variant="body2">هنوز اقدامی ثبت نشده است.</Typography> : <>
      {data.events.map(event => <Box key={event.id}>
        <Typography variant="body2">
          {EVENTS[event.type] ?? event.type}{event.from && event.to ? `: ${statuses[event.from]} ← ${statuses[event.to]}` : ""}
          {event.body && !["note", "follow_up"].includes(event.type) ? ` — ${event.body}` : ""}
        </Typography>
        <Typography variant="caption" color="text.secondary">{event.actor ?? "مشتری یا سامانه"} · {date(event.at)}</Typography>
      </Box>)}
    </>)}

    <PanelConfirmDialog open={ask === "start" || ask === "approve" || ask === "deliver"} busy={busy} cancel="انصراف"
      title={ask === "approve" ? "تأیید برای چاپ" : ask === "start" ? "شروع بررسی" : "ثبت تحویل"}
      confirm={ask === "approve" ? "تأیید برای چاپ" : ask === "start" ? "شروع بررسی" : "تحویل شد"}
      description={ask === "approve" ? "بریف ساخته می‌شود، سفارش «در حال آماده‌سازی» می‌شود و مشتری دیگر نمی‌تواند آن را لغو کند."
        : ask === "start" ? "سفارش «در حال پردازش» می‌شود و مشتری اعلان می‌گیرد." : "سفارش «تحویل‌شده» می‌شود."}
      onCancel={() => setAsk(undefined)} onConfirm={act} />

    <Dialog open={ask === "revise" || ask === "ship" || ask === "back"} onClose={() => { if (!busy) setAsk(undefined); }} fullWidth maxWidth="sm">
      <DialogTitle>{ask === "revise" ? "نیاز به اصلاح طرح" : ask === "ship" ? "ثبت ارسال" : "برگشت وضعیت"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {ask === "revise" && <>
            <Typography variant="body2">چاپ متوقف می‌شود و مشتری دلیل را می‌بیند.</Typography>
            <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
              {REASONS.map(reason => <Chip key={reason} label={reason} onClick={() => setText(reason)} color={text === reason ? "primary" : "default"} />)}
            </Stack>
          </>}
          {ask === "ship" && <Typography variant="body2">مشتری اعلان می‌گیرد و سفارش «ارسال‌شده» می‌شود.
            {data.delivery.kind === "courier" && data.delivery.date ? ` زمان انتخابی مشتری: ${day(data.delivery.date)}، ${data.delivery.slot?.from} تا ${data.delivery.slot?.to}.` : ""}</Typography>}
          {(ask !== "ship" || data.delivery.kind === "post") && <TextField autoFocus required value={text} multiline={ask !== "ship"}
            label={ask === "ship" ? "کد رهگیری" : "دلیل"} onChange={event => setText(event.target.value)}
            slotProps={{ htmlInput: { maxLength: ask === "ship" ? 100 : 500 } }} />}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setAsk(undefined)}>انصراف</Button>
        <Button variant="contained" disabled={busy || (!text.trim() && !(ask === "ship" && data.delivery.kind === "courier"))} onClick={act}>ثبت</Button>
      </DialogActions>
    </Dialog>

    <Dialog open={!!cancel} onClose={() => { if (!busy) setCancel(undefined); }} fullWidth maxWidth="sm">
      <DialogTitle>لغو سفارش</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">سفارش لغو می‌شود، مشتری اعلان می‌گیرد و مبلغ پرداختی بدون هزینهٔ لغو در انتظار بازگشت می‌ماند.</Typography>
          <TextField autoFocus required multiline label="دلیل" value={cancel?.reason ?? ""} slotProps={{ htmlInput: { maxLength: 500 } }}
            onChange={event => setCancel({ ...cancel!, reason: event.target.value })} />
          {data.status === "preparing" && <FormControlLabel label="کالای خام هنوز سالم است و به موجودی برگردد"
            control={<Checkbox checked={cancel?.restock ?? false} onChange={event => setCancel({ ...cancel!, restock: event.target.checked })} />} />}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setCancel(undefined)}>انصراف</Button>
        <Button variant="contained" color="error" disabled={busy || !cancel?.reason.trim()} onClick={() => void send("/cancel", "POST",
          { from: data.status, ...cancel }, "سفارش لغو شد.", () => setCancel(undefined))}>لغو سفارش</Button>
      </DialogActions>
    </Dialog>

    <Dialog open={!!refund} onClose={() => { if (!busy) setRefund(undefined); }} fullWidth maxWidth="sm">
      <DialogTitle>ثبت بازگشت وجه</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">ابتدا وجه را از درگاه یا بانک برگردانید، سپس اینجا ثبت کنید. مبلغ محاسبه‌شده {number.format(data.refund?.amount ?? 0)} تومان است و از {number.format(data.refund?.paid ?? 0)} تومان بیشتر نمی‌شود.</Typography>
          <TextField required label="مبلغ بازگشتی (تومان)" value={refund?.amount ?? ""} slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }}
            onChange={event => setRefund({ ...refund!, amount: normalizeNumber(event.target.value).replace(/\D/g, "") })} />
          <JalaliDatePicker label="تاریخ واریز *" size="medium" value={refund?.date ?? ""} maxDate={today()} disabled={busy}
            onChange={date => setRefund({ ...refund!, date })} />
          <TextField required label="شمارهٔ پیگیری" value={refund?.reference ?? ""} slotProps={{ htmlInput: { maxLength: 100, dir: "ltr" } }}
            onChange={event => setRefund({ ...refund!, reference: event.target.value })} />
          {Number(refund?.amount) !== data.refund?.amount && <TextField required label="دلیل تغییر مبلغ" value={refund?.reason ?? ""}
            slotProps={{ htmlInput: { maxLength: 500 } }} onChange={event => setRefund({ ...refund!, reason: event.target.value })} />}
          {message && !message.ok && <Alert severity="error">{message.text}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setRefund(undefined)}>انصراف</Button>
        <Button variant="contained" disabled={busy || !Number(refund?.amount) || !refund?.date || refund.date > today() || !refund.reference.trim()
          || (Number(refund.amount) !== data.refund?.amount && !refund.reason.trim())}
          onClick={() => void send("/refund", "POST", { ...refund, amount: Number(refund!.amount) }, "بازگشت وجه ثبت شد.", () => setRefund(undefined))}>ثبت</Button>
      </DialogActions>
    </Dialog>

    <Dialog open={!!address} onClose={() => { if (!busy) setAddress(undefined); }} fullWidth maxWidth="sm">
      <DialogTitle>اصلاح آدرس در {data.address.city}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">فقط به درخواست خریدار. شهر، هزینهٔ ارسال و مبلغ سفارش تغییر نمی‌کند.</Typography>
          {[["recipient_name", "نام گیرنده"], ["recipient_phone", "شمارهٔ گیرنده"], ["address_line", "آدرس"], ["postal_code", "کد پستی"], ["plate", "پلاک"], ["unit", "واحد"]].map(([key, label]) =>
            <TextField key={key} label={label} value={address?.[key] ?? ""} onChange={event => setAddress({ ...address, [key]: event.target.value })} />)}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setAddress(undefined)}>انصراف</Button>
        <Button variant="contained" disabled={busy} onClick={() => void send("/address", "PUT", address, "آدرس اصلاح شد.", () => setAddress(undefined))}>ثبت</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}

/** A private picture of the order; it is fetched with the signed-in token. */
function Picture({ path, alt }: { path: string; alt: string }) {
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

  if (failed) return <Typography variant="body2" color="error">{alt}: نمایش داده نشد</Typography>;
  if (!source) return <Typography role="status" variant="body2">در حال بارگذاری…</Typography>;
  return <Box component="img" src={source} alt={alt}
    sx={{ width: 160, height: 160, objectFit: "contain", border: 1, borderColor: "divider", borderRadius: 2 }} />;
}
