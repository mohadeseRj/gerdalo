"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, FormGroup, MenuItem, Stack, TextField, Typography,
} from "@mui/material";
import AuthImage from "@/components/common/AuthImage";
import { JalaliDatePicker } from "@/components/common/JalaliDatePicker";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { Link } from "@/i18n/routing";
import apiClient, { ApiError } from "@/lib/api-client";
import { normalizeNumber } from "@/lib/marketplace-format";
import { PageUrls } from "@/lib/pages";
import { designOrdersEndpoint, type AdminJob, type AdminVersion, type DesignOrderDetail } from "@/services/designJobService";
import { date, failure, number, plain } from "../orders/shared";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const messengers: Record<string, string> = { telegram: panelMessages.designOrder.telegram, bale: panelMessages.designOrder.bale, eitaa: panelMessages.designOrder.eitaa, rubika: panelMessages.designOrder.rubika, whatsapp: panelMessages.designOrder.whatsapp };
const states: Record<string, string> = {
  coordination: panelMessages.designOrder.coordination, assigned: panelMessages.designOrder.assigned, designing: panelMessages.designOrder.designing, review: panelMessages.designOrder.review,
  changes: panelMessages.designOrder.changes, approved: panelMessages.designOrder.approved, dropped: panelMessages.designOrder.dropped,
};
const assignmentStates: Record<string, string> = {
  new: panelMessages.designOrder.new, accepted: panelMessages.designOrder.accepted, rejected: panelMessages.designOrder.rejected, expired: panelMessages.designOrder.expired, reassigned: panelMessages.designOrder.reassigned,
  approved: panelMessages.designOrder.approved, closed: panelMessages.designOrder.closed,
};
/** The end of the chosen day in Tehran. */
const endOfDay = (day: string) => `${day.slice(0, 10)}T23:59:00+03:30`;
const toman = (value: number) => panelMessages.designOrder.toman.replace("{value}", () => String(number.format(value)));

type Send = (key: string, path: string, method: string, body?: unknown) => Promise<boolean>;
type Errors = { key: string; fields: Record<string, string[]>; text: string } | undefined;

/** One order's design work: contact, brief, referral, versions and the two approvals (F-289, F-387). */
export default function DesignOrder({ id }: { id: number }) {
  const panelText = useTranslations("panel.designOrder");
  const [data, setData] = useState<DesignOrderDetail>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Errors>();
  const base = `${designOrdersEndpoint}/${id}`;

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<DesignOrderDetail>(base, { requiresAuth: true, cache: "no-store", signal: controller.signal })
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [base, retry]);

  const send: Send = async (key, path, method, body) => {
    setBusy(true);
    setProblem(undefined);
    try {
      await apiClient(base + path, {
        method, requiresAuth: true, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
      });
      setRetry(value => value + 1);
      return true;
    } catch (failed) {
      const known = failed instanceof ApiError ? failed : undefined;
      const stale = known?.status === 409;
      setProblem({
        key, fields: known?.errors ?? {},
        text: stale ? panelText("text") : failure(failed),
      });
      if (stale) setRetry(value => value + 1);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;
  const writable = data.can.update && data.open;

  return <Stack spacing={3}>
    <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
      <Typography component="h2" variant="h6">{panelText("typography")} {plain.format(data.id)}</Typography>
      {data.urgent && <Chip color="warning" label={panelText("label")} />}
      <Box flex={1} />
      <Button component={Link} href={`${PageUrls.WebsiteDashboard.Orders}${data.id}/`} variant="outlined">{panelText("button")}</Button>
    </Stack>
    {!data.open && <Alert severity="info">{panelText("alert")}</Alert>}
    {error !== undefined && <Alert severity="error" action={<Button onClick={() => setRetry(retry + 1)}>{panelText("retry")}</Button>}>{panelText("alert2")}</Alert>}
    <Contact data={data} writable={writable} busy={busy} problem={problem} send={send} />
    {data.jobs.map(job => <Job key={`${job.id}:${job.revision}`} data={data} job={job} writable={writable} busy={busy} problem={problem} send={send} base={base} />)}
  </Stack>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <PanelFormCard><Stack spacing={2}><Typography component="h3" variant="h6">{title}</Typography>{children}</Stack></PanelFormCard>;
}

const Problem = ({ problem, at }: { problem: Errors; at: string }) =>
  problem?.key === at ? <Alert severity="error">{problem.text}</Alert> : null;

function Contact({ data, writable, busy, problem, send }: {
  data: DesignOrderDetail; writable: boolean; busy: boolean; problem: Errors; send: Send;
}) {
  const panelText = useTranslations("panel.designOrder");
  const [phone, setPhone] = useState(data.buyer.phone ?? "");
  const [messenger, setMessenger] = useState("");
  const [handle, setHandle] = useState("");
  const errorOf = (name: string) => problem?.key === "contact" ? problem.fields[name]?.[0] : undefined;

  return <Section title={panelText("title")}>
    <Typography variant="body2">{data.buyer.name || panelText("typography2")} {panelText("typography3")} {data.buyer.phone ?? panelText("typography4")}</Typography>
    {data.contact ? <Typography>

     {panelText("typography5")} {data.contact.phone} · {messengers[data.contact.messenger] ?? data.contact.messenger} · {data.contact.handle}
    </Typography> : <>
      <Alert severity="warning">{panelText("alert3")}</Alert>
      {writable && <Stack component="form" spacing={2} onSubmit={event => {
        event.preventDefault();
        void send("contact", "/contact", "PUT", { phone, messenger, handle });
      }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
          <TextField label={panelText("label2")} value={phone} onChange={event => setPhone(normalizeNumber(event.target.value))}
            error={!!errorOf("phone")} helperText={errorOf("phone")} fullWidth />
          <TextField select label={panelText("label3")} value={messenger} onChange={event => setMessenger(event.target.value)}
            error={!!errorOf("messenger")} helperText={errorOf("messenger")} fullWidth>
            {Object.entries(messengers).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
          <TextField label={panelText("label4")} value={handle} onChange={event => setHandle(event.target.value)}
            error={!!errorOf("handle")} helperText={errorOf("handle")} fullWidth />
        </Stack>
        <Problem problem={problem} at="contact" />
        <Button type="submit" variant="contained" disabled={busy} sx={{ alignSelf: "flex-start" }}>{panelText("button2")}</Button>
      </Stack>}
    </>}
  </Section>;
}

function Job({ data, job, writable, busy, problem, send, base }: {
  data: DesignOrderDetail; job: AdminJob; writable: boolean; busy: boolean; problem: Errors; send: Send; base: string;
}) {
  const panelText = useTranslations("panel.designOrder");
  const path = `/jobs/${job.id}`;
  const key = (name: string) => `${job.id}:${name}`;
  const errorOf = (at: string, name: string) => problem?.key === key(at) ? problem.fields[name]?.[0] : undefined;
  const [result, setResult] = useState(job.contact_result ?? "");
  const [brief, setBrief] = useState(job.brief ?? "");
  const [places, setPlaces] = useState(job.places);
  const [allowed, setAllowed] = useState(false);
  const [designer, setDesigner] = useState("");
  const [deadline, setDeadline] = useState("");
  const [fee, setFee] = useState("");
  const [reason, setReason] = useState("");
  const [dropReason, setDropReason] = useState("");
  const dropped = job.state === "dropped";
  const current = job.assignments[0];
  const moved = !!current && !!designer && current.designer_id !== Number(designer);
  const outside = job.settled_outside || job.assignments.some(item => item.accepted && item.designer_id !== Number(designer) && !!designer);
  const editable = writable && ["coordination", "assigned", "designing", "changes"].includes(job.state);
  const referable = writable && ["coordination", "assigned", "designing", "review", "changes"].includes(job.state);
  const size = (index: number) => job.areas.find(area => area.index === index);

  return <Stack spacing={2} component="section">
    <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
      <Typography component="h2" variant="h6">{job.product} · {job.pack}</Typography>
      <Chip variant="outlined" label={states[job.state] ?? job.state} />
    </Stack>
    <Typography variant="body2" color="text.secondary">
      {job.items.map(item => `${[item.color, item.size].filter(Boolean).join(" ") || job.product} × ${number.format(item.quantity)}`).join("، ")}
    </Typography>

    {dropped ? <Section title={panelText("title2")}>
      <Typography>{panelText("typography6")} {job.dropped_reason}</Typography>
      <Typography variant="body2">{panelText("typography7")}</Typography>
      <Problem problem={problem} at={key("restore")} />
      {writable && data.can.approve && <Button disabled={busy} sx={{ alignSelf: "flex-start" }}
        onClick={() => void send(key("restore"), `${path}/restore`, "POST", { revision: job.revision })}>{panelText("button3")}</Button>}
    </Section> : <>
      <Section title={panelText("title3")}>
        <TextField label={panelText("label5")} value={result} onChange={event => setResult(event.target.value)} multiline minRows={2} disabled={!editable} />
        <TextField label={panelText("label6")} value={brief} onChange={event => setBrief(event.target.value)} multiline minRows={3} disabled={!editable}
          error={!!errorOf("brief", "brief")} helperText={errorOf("brief", "brief") ?? panelText("helperText")} />
        <FormGroup>
          <Typography variant="body2" fontWeight={700}>{panelText("typography8")}</Typography>
          {!job.areas.length && <Alert severity="error">{panelText("alert4")}</Alert>}
          {job.areas.map(area => <FormControlLabel key={area.index} disabled={!editable}
            label={panelText("label7", { name: area.name, value2: number.format(area.width_mm / 10), value3: number.format(area.height_mm / 10) })}
            control={<Checkbox checked={places.includes(area.index)} onChange={(_, checked) =>
              setPlaces(checked ? [...places, area.index] : places.filter(index => index !== area.index))} />} />)}
        </FormGroup>
        <Problem problem={problem} at={key("brief")} />
        {editable && <Button variant="contained" disabled={busy} sx={{ alignSelf: "flex-start" }}
          onClick={() => void send(key("brief"), path, "PUT", { revision: job.revision, contact_result: result, brief, places })}>{panelText("button4")}</Button>}

        <Typography variant="body2" fontWeight={700}>{panelText("typography9")}</Typography>
        {!job.references.length && <Typography variant="body2" color="text.secondary">{panelText("typography10")}</Typography>}
        <Stack direction="row" gap={1.5} flexWrap="wrap">
          {job.references.map(reference => <Stack key={reference} spacing={0.5} alignItems="center">
            <AuthImage path={`${base}${path}/references/${reference}`} alt={panelText("alt")} />
            {writable && <Button size="small" color="error" disabled={busy}
              onClick={() => void send(key("reference"), `${path}/references/${reference}`, "DELETE")}>{panelText("delete")}</Button>}
          </Stack>)}
        </Stack>
        {writable && <>
          <FormControlLabel label={panelText("label8")}
            control={<Checkbox checked={allowed} onChange={(_, checked) => setAllowed(checked)} />} />
          <Button component="label" variant="outlined" disabled={busy || !allowed} sx={{ alignSelf: "flex-start" }}>

           {panelText("button5")}
            <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const body = new FormData();
              body.append("file", file);
              body.append("allowed", "1");
              void send(key("reference"), `${path}/references`, "POST", body);
            }} />
          </Button>
        </>}
        <Problem problem={problem} at={key("reference")} />
      </Section>

      <Section title={panelText("title4")}>
        {job.assignments.map(item => <Box key={item.id}>
          <Typography variant="body2" fontWeight={700}>{item.designer} · {assignmentStates[item.status] ?? item.status}</Typography>
          <Typography variant="body2" color="text.secondary">
            {item.fee === null ? panelText("typography11") : panelText("typography12", { fee: toman(item.fee) })} {panelText("typography13")} {date(item.deadline)}
            {item.status === "new" && panelText("typography14", { value: date(item.answer_due) })}
            {item.reason && panelText("typography15", { reason: item.reason })}
          </Typography>
        </Box>)}
        {referable && <>
          {!data.designers.length && <Alert severity="warning">{panelText("alert5")}</Alert>}
          <TextField select label={panelText("label9")} value={designer} onChange={event => setDesigner(event.target.value)}
            error={!!errorOf("assign", "designer_id")} helperText={errorOf("assign", "designer_id")}>
            {data.designers.map(item => <MenuItem key={item.id} value={String(item.id)}>
              {item.name} · {[item.specialties].flat().filter(Boolean).join("، ") || panelText("menuItem")} · {number.format(item.open)} {panelText("menuItem2")}
            </MenuItem>)}
          </TextField>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
            <Box flex={1}><JalaliDatePicker label={panelText("label10")} value={deadline} onChange={setDeadline} size="medium"
              error={!!errorOf("assign", "deadline")} helperText={errorOf("assign", "deadline")} /></Box>
            {outside ? <Alert severity="info" sx={{ flex: 1 }}>{panelText("alert6")}</Alert>
              : <TextField label={panelText("label11")} value={fee} inputMode="numeric" sx={{ flex: 1 }}
                onChange={event => setFee(normalizeNumber(event.target.value).replace(/\D/g, ""))}
                error={!!errorOf("assign", "fee_toman")} helperText={errorOf("assign", "fee_toman")} />}
          </Stack>
          {moved && <TextField label={panelText("label12")} value={reason} onChange={event => setReason(event.target.value)}
            error={!!errorOf("assign", "reason")} helperText={errorOf("assign", "reason")} />}
          <Problem problem={problem} at={key("assign")} />
          <Button variant="contained" disabled={busy || !designer || !deadline} sx={{ alignSelf: "flex-start" }}
            onClick={() => void send(key("assign"), `${path}/assign`, "POST", {
              revision: job.revision, designer_id: Number(designer), deadline: endOfDay(deadline),
              fee_toman: outside || fee === "" ? null : Number(fee), reason: moved ? reason : null,
            })}>{moved ? panelText("button6") : panelText("button7")}</Button>
        </>}
      </Section>

      {job.questions.length > 0 && <Section title={panelText("title5")}>
        {job.questions.map(item => <Question key={item.id} item={item} writable={writable} busy={busy}
          onAnswer={answer => void send(key("question"), `${path}/questions/${item.id}`, "PUT", { answer })} />)}
        <Problem problem={problem} at={key("question")} />
      </Section>}

      <Section title={panelText("title6")}>
        {!job.versions.length && <Typography variant="body2" color="text.secondary">{panelText("typography16")}</Typography>}
        {job.versions.map((version, index) => <Version key={version.id} version={version} latest={index === 0} size={size}
          base={`${base}${path}/versions/${version.id}`}>
          {index === 0 && writable && ["review", "approved"].includes(job.state) && <Review data={data} job={job} version={version}
            busy={busy} problem={problem} send={send} />}
        </Version>)}
      </Section>

      {writable && data.can.approve && <Section title={panelText("title7")}>
        <Typography variant="body2">{panelText("typography17")}</Typography>
        <TextField label={panelText("label13")} value={dropReason} onChange={event => setDropReason(event.target.value)} />
        <Problem problem={problem} at={key("drop")} />
        <Button color="error" disabled={busy || !dropReason.trim()} sx={{ alignSelf: "flex-start" }}
          onClick={() => void send(key("drop"), `${path}/drop`, "POST", { revision: job.revision, reason: dropReason })}>{panelText("button8")}</Button>
      </Section>}
    </>}
  </Stack>;
}

function Question({ item, writable, busy, onAnswer }: {
  item: AdminJob["questions"][number]; writable: boolean; busy: boolean; onAnswer: (answer: string) => void;
}) {
  const panelText = useTranslations("panel.designOrder");
  const [answer, setAnswer] = useState("");
  return <Stack spacing={1}>
    <Typography fontWeight={700} sx={{ overflowWrap: "anywhere" }}>{item.question}</Typography>
    {item.answer ? <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{item.answer}{item.by && ` · ${item.by}`}</Typography>
      : writable ? <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "flex-start" }}>
        <TextField label={panelText("label14")} value={answer} onChange={event => setAnswer(event.target.value)} fullWidth multiline />
        <Button variant="outlined" disabled={busy || !answer.trim()} onClick={() => onAnswer(answer)}>{panelText("button9")}</Button>
      </Stack> : <Typography variant="body2" color="text.secondary">{panelText("typography18")}</Typography>}
  </Stack>;
}

function Version({ version, latest, size, base, children }: {
  version: AdminVersion; latest: boolean; size: (index: number) => AdminJob["areas"][number] | undefined; base: string; children: ReactNode;
}) {
  const interfaceText = useTranslations("panel.interfaceLabels");
  const panelText = useTranslations("panel.designOrder");
  return <Stack spacing={1.5} sx={{ borderBottom: "1px solid var(--line)", pb: 2 }}>
    <Typography fontWeight={700}>{panelText("typography19")} {number.format(version.number)}{latest ? panelText("typography20") : ""}</Typography>
    <Typography variant="body2" color="text.secondary">{version.designer} · {date(version.created_at)}</Typography>
    {version.note && <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{panelText("typography21")} {version.note}</Typography>}
    <Stack direction="row" gap={2} flexWrap="wrap">
      <Stack spacing={0.5} alignItems="center">
        <AuthImage path={`${base}/preview`} alt={panelText("alt2", { number: version.number })} size={180} />
        <Typography variant="caption">{panelText("typography22")}</Typography>
      </Stack>
      {version.files.map(file => <Stack key={file.place} spacing={0.5} alignItems="center">
        <AuthImage path={`${base}/${file.place}`} alt={panelText("alt3", { name: file.name })} />
        <Typography variant="caption">{size(file.place)?.name ?? file.name} · {number.format(file.ppi)} {interfaceText("ppi")}</Typography>
        {file.low && <Chip size="small" color="warning" label={panelText("label15")} />}
      </Stack>)}
    </Stack>
    {version.comment && <Alert severity="warning">{panelText("alert7")} {version.comment}</Alert>}
    {version.client && <Typography variant="body2">{panelText("typography23")} {date(version.client.at)} · {version.client.by}</Typography>}
    {version.print && <Typography variant="body2">{panelText("typography24")} {date(version.print.at)} · {version.print.by}</Typography>}
    {children}
  </Stack>;
}

function Review({ data, job, version, busy, problem, send }: {
  data: DesignOrderDetail; job: AdminJob; version: AdminVersion; busy: boolean; problem: Errors; send: Send;
}) {
  const panelText = useTranslations("panel.designOrder");
  const [client, setClient] = useState(!!version.client);
  const [print, setPrint] = useState(!!version.print);
  const [comment, setComment] = useState("");
  const [deadline, setDeadline] = useState("");
  const approvals = `${job.id}:approvals`;
  const changes = `${job.id}:changes`;
  const done = job.state === "approved";
  const same = client === !!version.client && print === !!version.print;
  const record = (nextClient: boolean, nextPrint: boolean) => void send(approvals, `/jobs/${job.id}/approvals`, "POST",
    { revision: job.revision, version: version.id, client: nextClient, print: nextPrint });

  return <Stack spacing={2}>
    {data.can.approve ? <>
      <FormGroup>
        <FormControlLabel label={panelText("label16")} control={<Checkbox checked={client} onChange={(_, checked) => setClient(checked)} />} />
        <FormControlLabel label={panelText("label17")} control={<Checkbox checked={print} onChange={(_, checked) => setPrint(checked)} />} />
      </FormGroup>
      <Problem problem={problem} at={approvals} />
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button variant="outlined" disabled={busy || same} onClick={() => record(client, print)}>{panelText("button10")}</Button>
        {!done && <Button variant="contained" disabled={busy || !client || !print} onClick={() => record(true, true)}>{panelText("button11")}</Button>}
      </Stack>
      {done && <Alert severity="success">{panelText("alert8")}</Alert>}
    </> : <Alert severity="info">{panelText("alert9")}</Alert>}
    <TextField label={panelText("label18")} value={comment} onChange={event => setComment(event.target.value)} multiline minRows={2}
      error={problem?.key === changes && !!problem.fields.comment} />
    <Box sx={{ maxWidth: 320 }}><JalaliDatePicker label={panelText("label19")} value={deadline} onChange={setDeadline} size="medium" /></Box>
    {problem?.key === changes && <Alert severity="error">{problem.text}</Alert>}
    <Button variant="outlined" disabled={busy || !comment.trim()} sx={{ alignSelf: "flex-start" }}
      onClick={() => void send(changes, `/jobs/${job.id}/changes`, "POST",
        { revision: job.revision, comment, deadline: deadline ? endOfDay(deadline) : null })}>{panelText("button12")}</Button>
  </Stack>;
}
