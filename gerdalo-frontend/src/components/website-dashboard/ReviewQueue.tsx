"use client";

import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, FormControlLabel, Checkbox, MenuItem, Stack, Tab, TableCell, TableRow, Tabs, TextField, Typography } from "@mui/material";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelPagination, PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import PrivateImage from "@/components/website/reviews/PrivateImage";
import apiClient, { ApiError } from "@/lib/api-client";
import ReviewStars from '@/components/website/reviews/ReviewStars';

type Kind = "review" | "question";
type Row = { id: number; name: string; date: string; reviewer: string | null };
type Queue = { data: Row[]; current_page: number; last_page: number; total: number; counts: Record<Kind, number> };
type Item = {
  id: number; status: string; type: "ready" | "raw"; name: string; slug: string | null; author: string; reviewer: string | null;
  body: string | null; date: string; rating?: number; color?: string | null; size?: string | null; model?: string | null;
  images?: string[]; hidden?: string[]; version?: number; published?: { rating: number; body: string | null; images: string[] } | null;
};

const endpoint = "/v1/admin/reviews";
const number = new Intl.NumberFormat("fa-IR");
const date = (value: string) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const reasons: Record<Kind, string[]> = {
  review: ["متن توهین‌آمیز یا نامناسب است", "دیدگاه دربارهٔ این کالا نیست", "اطلاعات شخصی یا تبلیغ در متن است"],
  question: ["پرسش تکراری است", "پرسش دربارهٔ این کالا نیست", "اطلاعات شخصی یا تبلیغ در متن است"],
};
const failure = (error: unknown) => error instanceof ApiError && !error.status ? "اتصال اینترنت قطع شده است. دوباره تلاش کنید."
  : error instanceof ApiError && error.status === 403 ? "به این کار دسترسی نداری."
  : error instanceof ApiError && error.status === 409 ? "این مورد هم‌زمان تغییر کرده است. اطلاعات تازه نمایش داده شد." : "انجام نشد. دوباره تلاش کنید.";

/** Reviews and questions waiting for a decision, oldest first; the next one opens by itself (F-392). */
export default function ReviewQueue() {
  const [kind, setKind] = useState<Kind>("review");
  const [page, setPage] = useState(1);
  const [queue, setQueue] = useState<Queue>();
  const [open, setOpen] = useState<number>();
  const [item, setItem] = useState<Item>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const [hidden, setHidden] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [answer, setAnswer] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("type") === "question") setKind("question");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Queue>(`${endpoint}/${kind}?page=${page}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setQueue).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [kind, page, retry]);

  useEffect(() => {
    setItem(undefined);
    setReason("");
    setAnswer("");
    if (!open) return;
    const controller = new AbortController();
    apiClient<Item>(`${endpoint}/${kind}/${open}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(found => { setItem(found); setHidden(found.hidden ?? []); })
      .catch(error => { if (!controller.signal.aborted) setMessage({ ok: false, text: failure(error) }); });
    return () => controller.abort();
  }, [kind, open, retry]);

  if (error || !queue) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  async function decide(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await apiClient<{ next: number | null }>(`${endpoint}/${kind}/${open}`, { method: "POST", requiresAuth: true, body: JSON.stringify(body) });
      setMessage({ ok: true, text: done });
      setOpen(result.next ?? undefined);
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  const picture = (image: string) => `${endpoint}/images/${item!.id}/${image}`;
  const reasonFields = <Stack spacing={1.5}>
    <TextField select size="small" label="دلیل‌های آماده" value={reasons[kind].includes(reason) ? reason : ""} onChange={event => setReason(event.target.value)}>
      {reasons[kind].map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}
    </TextField>
    <TextField size="small" multiline minRows={2} label={kind === "review" ? "دلیل رد" : "دلیل منتشرنشدن"} value={reason}
      onChange={event => setReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
  </Stack>;

  return <Stack spacing={3}>
    <Tabs value={kind} onChange={(_, value: Kind) => { setKind(value); setPage(1); setOpen(undefined); setQueue(undefined); setMessage(undefined); }} aria-label="نوع بررسی">
      <Tab value="review" label={`دیدگاه‌ها (${number.format(queue.counts.review)})`} />
      <Tab value="question" label={`پرسش‌ها (${number.format(queue.counts.question)})`} />
    </Tabs>
    {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}

    {open && (!item ? <PanelSectionState error={undefined} retry={() => setRetry(retry + 1)} /> : <PanelFormCard>
      <Stack spacing={2} sx={{ overflowWrap: "anywhere" }}>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
          <Typography component="h2" variant="h6">{item.name}</Typography>
          <Button variant="text" onClick={() => setOpen(undefined)}>بستن</Button>
        </Stack>
        {item.reviewer && <Alert severity="warning">در حال بررسی توسط {item.reviewer}</Alert>}
        <Typography variant="body2" color="text.secondary">
          {[item.author, date(item.date), item.type === "ready" ? "محصول آماده" : "کالای خام",
            item.color && `رنگ ${item.color}`, item.size && `سایز ${item.size}`, item.model && `مدل ${item.model}`].filter(Boolean).join(" · ")}
        </Typography>
        {item.status !== "pending" && <Alert severity="info">دربارهٔ این مورد تصمیم گرفته شده است.</Alert>}
        {kind === "review" && <ReviewStars readOnly value={item.rating} />}
        <Typography sx={{ whiteSpace: "pre-wrap" }}>{item.body || "بدون متن"}</Typography>
        {!!item.images?.length && <Stack direction="row" gap={2} flexWrap="wrap">
          {item.images.map((image, index) => <Stack key={image} alignItems="center">
            <Box sx={{ opacity: hidden.includes(image) ? 0.35 : 1 }}><PrivateImage path={picture(image)} alt={`تصویر ${number.format(index + 1)}`} size={140} /></Box>
            <FormControlLabel label="پنهان شود" control={<Checkbox checked={hidden.includes(image)}
              onChange={event => setHidden(current => event.target.checked ? [...current, image] : current.filter(id => id !== image))} />} />
          </Stack>)}
        </Stack>}
        {item.published && <Alert severity="info" icon={false}>
          <Typography fontWeight={700}>نسخه‌ای که اکنون در سایت است</Typography>
          <ReviewStars readOnly size="small" value={item.published.rating} />
          <Typography sx={{ whiteSpace: "pre-wrap" }}>{item.published.body || "بدون متن"}</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {item.published.images.map((image, index) => <PrivateImage key={image} path={picture(image)} alt={`تصویر منتشرشدهٔ ${number.format(index + 1)}`} />)}
          </Stack>
        </Alert>}

        {item.status === "pending" && (kind === "review" ? <>
          <Button variant="contained" disabled={busy} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "approve", version: item.version, hidden }, "دیدگاه منتشر شد.")}>تأیید و انتشار</Button>
          {reasonFields}
          <Button variant="outlined" color="error" disabled={busy || !reason.trim()} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "reject", version: item.version, reason: reason.trim() }, "دیدگاه رد شد.")}>رد دیدگاه</Button>
        </> : <>
          <TextField multiline minRows={3} label="پاسخ با نام گردالو" value={answer} onChange={event => setAnswer(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 2000 } }} />
          <Button variant="contained" disabled={busy || !answer.trim()} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "answer", answer: answer.trim() }, "پاسخ منتشر شد.")}>پاسخ و انتشار</Button>
          {reasonFields}
          <Button variant="outlined" color="error" disabled={busy || !reason.trim()} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "hide", reason: reason.trim() }, "پرسش منتشر نشد.")}>منتشر نشود</Button>
        </>)}
      </Stack>
    </PanelFormCard>)}

    {!queue.data.length ? <Alert severity="info">موردی در صف نیست.</Alert> : <>
      <PanelTable label="صف بررسی" columns={["کالا", "تاریخ ارسال", "همکار", ""]}>
        {queue.data.map(row => <TableRow key={row.id} selected={row.id === open}>
          <TableCell sx={{ overflowWrap: "anywhere" }}>{row.name}</TableCell>
          <TableCell>{date(row.date)}</TableCell>
          <TableCell>{row.reviewer ? <Chip size="small" label={row.reviewer} /> : "—"}</TableCell>
          <TableCell><Button size="small" variant="outlined" onClick={() => { setMessage(undefined); setOpen(row.id); }}>بررسی</Button></TableCell>
        </TableRow>)}
      </PanelTable>
      <PanelPagination page={queue.current_page} count={queue.last_page} onPage={setPage} />
    </>}
  </Stack>;
}
