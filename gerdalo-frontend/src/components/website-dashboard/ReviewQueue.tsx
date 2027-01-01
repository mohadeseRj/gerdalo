"use client";

import WorkReview from "./catalog/designs/WorkReview";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Chip, FormControlLabel, Checkbox, MenuItem, Stack, Tab, TableCell, TableRow, Tabs, TextField, Typography } from "@mui/material";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelPagination, PanelTable } from "@/components/panel/PanelList";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import PrivateImage from "@/components/website/reviews/PrivateImage";
import apiClient, { ApiError } from "@/lib/api-client";
import ReviewStars from '@/components/website/reviews/ReviewStars';
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

type Kind = "review" | "question" | "collection" | "profile";
type Cover = { bios?: Record<string, string>; names: Record<string, string>; image_url: string | null };
type Row = { kind?: "design" | "profile" | "collection"; id: number; name: string; date: string; reviewer: string | null };
type Queue = { data: Row[]; current_page: number; last_page: number; total: number; counts: Record<Kind, number> };
type Item = {
  id: number; status: string; type: "ready" | "raw"; name: string; slug: string | null; author: string; reviewer: string | null;
  body: string | null; date: string; rating?: number; color?: string | null; size?: string | null; model?: string | null;
  images?: string[]; hidden?: string[]; version?: number; published?: { rating: number; body: string | null; images: string[] } | null;
  proposed?: Cover;
};

const endpoint = "/v1/admin/reviews";
const number = new Intl.NumberFormat("fa-IR");
const date = (value: string) => new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const reasons: Record<Kind, string[]> = {
  review: [panelMessages.reviewQueue.review, panelMessages.reviewQueue.review2, panelMessages.reviewQueue.review3],
  question: [panelMessages.reviewQueue.question, panelMessages.reviewQueue.question2, panelMessages.reviewQueue.review3],
  profile: [panelMessages.reviewQueue.profile, panelMessages.reviewQueue.profile2, panelMessages.reviewQueue.profile3],
  collection: [panelMessages.reviewQueue.collection, panelMessages.reviewQueue.collection2, panelMessages.reviewQueue.collection3, panelMessages.reviewQueue.collection4],
};

/** The name and cover of a designer collection; nothing else of it is reviewed (F-392). */
function CoverVersion({ title, value }: { title: string; value: Cover }) {
  const panelText = useTranslations("panel.reviewQueue");
  return <Box sx={{ flex: 1, minWidth: 0 }}>
    <Typography fontWeight={700} sx={{ mb: 1 }}>{title}</Typography>
    {value.image_url ? <Box component="img" src={value.image_url} alt={title}
      style={{ width: "100%", maxWidth: 360, height: "auto", aspectRatio: "4 / 3" }} sx={{ objectFit: "cover", display: "block" }} />
      : <Typography color="text.secondary">{panelText("typography")}</Typography>}
    <Typography sx={{ mt: 1 }}>{panelText("typography2")} {value.names.fa || "—"}</Typography>
    {value.bios && Object.entries(value.bios).map(([code, bio]) => <Typography key={code} sx={{ whiteSpace: "pre-wrap" }}>{code} · {bio}</Typography>)}
    <Typography>{panelText("typography3")} <bdi>{value.names.en || "—"}</bdi></Typography>
  </Box>;
}
const failure = (error: unknown) => error instanceof ApiError && !error.status ? panelMessages.reviewQueue.failure
  : error instanceof ApiError && error.status === 403 ? panelMessages.reviewQueue.failure2
  : error instanceof ApiError && error.status === 409 ? panelMessages.reviewQueue.failure3 : panelMessages.reviewQueue.failed;

/** Reviews and questions waiting for a decision, oldest first; the next one opens by itself (F-392). */
export default function ReviewQueue() {
  const panelText = useTranslations("panel.reviewQueue");
  const [tab, setTab] = useState<Kind | "studio">("review");
  const [selected, setSelected] = useState<Row["kind"]>();
  const kind = tab === "studio" ? selected ?? "profile" : tab;
  const [page, setPage] = useState(1);
  const [queue, setQueue] = useState<Queue>();
  const openNext = useRef(false);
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
    const type = new URLSearchParams(window.location.search).get("type");
    if (type === "question" || type === "collection" || type === "profile") setTab(type);
    if (type === "studio") setTab(type);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Queue>(`${endpoint}/${tab}?page=${page}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(result => {
        setQueue(result);
        if (tab === "studio" && openNext.current) {
          openNext.current = false;
          setSelected(result.data[0]?.kind);
          setOpen(result.data[0]?.id);
        }
      }).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [tab, page, retry]);

  useEffect(() => {
    setItem(undefined);
    setReason("");
    setAnswer("");
    if (!open || kind === "design") return;
    const controller = new AbortController();
    apiClient<Item>(`${endpoint}/${kind}/${open}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(found => { setItem(found); setHidden(found.hidden ?? []); })
      .catch(error => { if (!controller.signal.aborted) setMessage({ ok: false, text: failure(error) }); });
    return () => controller.abort();
  }, [kind, open, retry]);

  if (error || !queue) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  function nextStudioItem() {
    openNext.current = true;
    setOpen(undefined);
    setPage(1);
    setRetry(value => value + 1);
  }

  async function decide(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await apiClient<{ next: number | null }>(`${endpoint}/${kind}/${open}`, { method: "POST", requiresAuth: true, body: JSON.stringify(body) });
      setMessage({ ok: true, text: done });
      if (tab === "studio") nextStudioItem();
      else setOpen(result.next ?? undefined);
    } catch (error) {
      setMessage({ ok: false, text: failure(error) });
    } finally {
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  const picture = (image: string) => `${endpoint}/images/${item!.id}/${image}`;
  const reasonFields = <Stack spacing={1.5}>
    <TextField select size="small" label={panelText("label")} value={reasons[kind === "design" ? "profile" : kind].includes(reason) ? reason : ""} onChange={event => setReason(event.target.value)}>
      {reasons[kind === "design" ? "profile" : kind].map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}
    </TextField>
    <TextField size="small" multiline minRows={2} label={kind === "review" ? panelText("label2") : kind === "question" ? panelText("label3") : panelText("label4")} value={reason}
      onChange={event => setReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
  </Stack>;

  return <Stack spacing={3}>
    <Tabs variant="scrollable" value={tab} onChange={(_, value: Kind | "studio") => { openNext.current = false; setTab(value); setPage(1); setOpen(undefined); setQueue(undefined); setMessage(undefined); }} aria-label={panelText("arialabel")}>
      <Tab value="studio" label={panelText("label5")} />
      <Tab value="review" label={panelText("label6", { review: number.format(queue.counts.review) })} />
      <Tab value="question" label={panelText("label7", { question: number.format(queue.counts.question) })} />
      <Tab value="profile" label={panelText("label8") + number.format(queue.counts.profile) + ")"} />
      <Tab value="collection" label={panelText("label9", { collection: number.format(queue.counts.collection) })} />
    </Tabs>
    {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}

    {open && (kind === "collection" || kind === "profile") && item?.proposed && <PanelFormCard>
      <Stack spacing={2} sx={{ overflowWrap: "anywhere" }}>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
          <Typography component="h2" variant="h6">{item.proposed.names.fa || item.name}</Typography>
          <Button variant="text" onClick={() => setOpen(undefined)}>{panelText("close")}</Button>
        </Stack>
        {item.reviewer && <Alert severity="warning">{panelText("alert")} {item.reviewer}</Alert>}
        <Typography variant="body2" color="text.secondary">{[item.author, item.date && date(item.date), kind === "profile" ? panelText("typography4") : panelText("typography5")].filter(Boolean).join(" · ")}</Typography>
        {item.status !== "pending" && <Alert severity="info">{panelText("alert2")}</Alert>}
        <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
          {item.published && <CoverVersion title={panelText("title")} value={item.published as unknown as Cover} />}
          <CoverVersion title={item.published ? panelText("title2") : panelText("title3")} value={item.proposed} />
        </Stack>
        {item.status === "pending" && <>
          <Button variant="contained" disabled={busy} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "approve", version: item.version }, kind === "profile" ? panelText("onClick") : panelText("onClick2"))}>{panelText("approve")}</Button>
          {reasonFields}
          <Button variant="outlined" color="error" disabled={busy || !reason.trim()} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "changes", version: item.version, reason: reason.trim() }, panelText("onClick3"))}>{panelText("button")}</Button>
        </>}
      </Stack>
    </PanelFormCard>}

    {open && kind === "design" && <>
      <Button onClick={() => setOpen(undefined)}>{panelText("close")}</Button>
      <WorkReview key={open} id={open} onDecision={nextStudioItem} />
    </>}
    {open && kind !== "design" && !((kind === "collection" || kind === "profile") && item?.proposed) && (!item ? <PanelSectionState error={undefined} retry={() => setRetry(retry + 1)} /> : <PanelFormCard>
      <Stack spacing={2} sx={{ overflowWrap: "anywhere" }}>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
          <Typography component="h2" variant="h6">{item.name}</Typography>
          <Button variant="text" onClick={() => setOpen(undefined)}>{panelText("close")}</Button>
        </Stack>
        {item.reviewer && <Alert severity="warning">{panelText("alert")} {item.reviewer}</Alert>}
        <Typography variant="body2" color="text.secondary">
          {[item.author, date(item.date), item.type === "ready" ? panelText("typography6") : panelText("typography7"),
            item.color && panelText("typography8", { color: item.color }), item.size && panelText("typography9", { size: item.size }), item.model && panelText("typography10", { model: item.model })].filter(Boolean).join(" · ")}
        </Typography>
        {item.status !== "pending" && <Alert severity="info">{panelText("alert2")}</Alert>}
        {kind === "review" && <ReviewStars readOnly value={item.rating} />}
        <Typography sx={{ whiteSpace: "pre-wrap" }}>{item.body || panelText("typography11")}</Typography>
        {!!item.images?.length && <Stack direction="row" gap={2} flexWrap="wrap">
          {item.images.map((image, index) => <Stack key={image} alignItems="center">
            <Box sx={{ opacity: hidden.includes(image) ? 0.35 : 1 }}><PrivateImage path={picture(image)} alt={panelText("alt", { value: number.format(index + 1) })} size={140} /></Box>
            <FormControlLabel label={panelText("label10")} control={<Checkbox checked={hidden.includes(image)}
              onChange={event => setHidden(current => event.target.checked ? [...current, image] : current.filter(id => id !== image))} />} />
          </Stack>)}
        </Stack>}
        {item.published && <Alert severity="info" icon={false}>
          <Typography fontWeight={700}>{panelText("typography12")}</Typography>
          <ReviewStars readOnly size="small" value={item.published.rating} />
          <Typography sx={{ whiteSpace: "pre-wrap" }}>{item.published.body || panelText("typography11")}</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {item.published.images.map((image, index) => <PrivateImage key={image} path={picture(image)} alt={panelText("alt2", { value: number.format(index + 1) })} />)}
          </Stack>
        </Alert>}

        {item.status === "pending" && (kind === "review" ? <>
          <Button variant="contained" disabled={busy} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "approve", version: item.version, hidden }, panelText("onClick4"))}>{panelText("button2")}</Button>
          {reasonFields}
          <Button variant="outlined" color="error" disabled={busy || !reason.trim()} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "reject", version: item.version, reason: reason.trim() }, panelText("onClick5"))}>{panelText("button3")}</Button>
        </> : <>
          <TextField multiline minRows={3} label={panelText("label11")} value={answer} onChange={event => setAnswer(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 2000 } }} />
          <Button variant="contained" disabled={busy || !answer.trim()} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "answer", answer: answer.trim() }, panelText("onClick6"))}>{panelText("button4")}</Button>
          {reasonFields}
          <Button variant="outlined" color="error" disabled={busy || !reason.trim()} sx={{ alignSelf: "flex-start" }}
            onClick={() => void decide({ action: "hide", reason: reason.trim() }, panelText("onClick7"))}>{panelText("button5")}</Button>
        </>)}
      </Stack>
    </PanelFormCard>)}

    {!queue.data.length ? <Alert severity="info">{panelText("alert3")}</Alert> : <>
      <PanelTable label={panelText("label12")} columns={[tab === "studio" ? panelText("columns") : kind === "profile" ? panelText("columns2") : kind === "collection" ? panelText("columns3") : panelText("columns4"), panelText("columns5"), panelText("columns6"), ""]}>
        {queue.data.map(row => <TableRow key={row.kind + "-" + row.id} selected={row.id === open && (!row.kind || row.kind === kind)}>
          <TableCell sx={{ overflowWrap: "anywhere" }}>{row.kind && ({ profile: panelText("profile4"), design: panelText("design"), collection: panelText("columns3") }[row.kind] + " · ")}{row.name}</TableCell>
          <TableCell>{date(row.date)}</TableCell>
          <TableCell>{row.reviewer ? <Chip size="small" label={row.reviewer} /> : "—"}</TableCell>
          <TableCell><Button size="small" variant="outlined" onClick={() => { setMessage(undefined); setSelected(row.kind); setOpen(row.id); }}>{panelText("button6")}</Button></TableCell>
        </TableRow>)}
      </PanelTable>
      <PanelPagination page={queue.current_page} count={queue.last_page} onPage={setPage} />
    </>}
  </Stack>;
}
