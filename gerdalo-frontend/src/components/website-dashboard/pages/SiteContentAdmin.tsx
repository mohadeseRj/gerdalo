"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, Dialog, DialogTitle, DialogContent, DialogActions, FormControlLabel, Stack, TextField, Typography } from "@mui/material";
import { PanelFormCard } from "@/components/panel/PanelForm";
import PanelLanguageTabs from "@/components/panel/PanelLanguageTabs";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { hasPermission } from "@/lib/permissions";
import { useAuth } from "@/contexts/AuthContext";
import { PageUrls } from "@/lib/pages";
import { mediaUrl } from "@/lib/site-content";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

type Text = { fa: string | null; en: string | null };
type Item = { id: string; image: string; name: Text; x?: number; y?: number; size?: number };
type Home = {
  hero: { slides: string[]; eyebrow: Text; titleLine1: Text; titleAccent: Text; speechBubble: Text; imageAlt: Text; benefits: Text[] };
  steps: Text[];
  invitation: { image: string | null; title: Text; description: Text; cta: Text };
  studio: { designs: Item[]; products: Item[] };
  featured: number[];
};
type Footer = { description: Text; social: Record<string, string | null>; badges: Record<string, string | null> };
type Candidate = { id: number; name: string; products: number; reason: "designer" | "permission" | "products" | null };
type ProductPageCopy = { benefits: (Text & { ready_only?: boolean })[]; shipping: Text[]; print_guide?: Text };
type Directory = { subtitle: Text; invitation: { title: Text; description: Text; cta: Text } };
type Content = Home & Footer & ProductPageCopy & Directory;
type Record_ = { draft: Content; published: Content; version: number; published_at: string | null; candidates?: Candidate[] };
type Key = "home" | "footer" | "product" | "designers";
const productLists = [["benefits", panelMessages.siteContentAdmin.productLists, panelMessages.siteContentAdmin.productLists2], ["shipping", panelMessages.siteContentAdmin.productLists3, panelMessages.siteContentAdmin.productLists4]] as const;

const endpoint = "/v1/website/site-content/";
const options = { requiresAuth: true, cache: "no-store" } as const;
const reasons = { designer: panelMessages.siteContentAdmin.designer, permission: panelMessages.siteContentAdmin.permission, products: panelMessages.siteContentAdmin.products };
const socialNames: Record<string, string> = { instagram: panelMessages.siteContentAdmin.instagram, bale: panelMessages.siteContentAdmin.bale, eitaa: panelMessages.siteContentAdmin.eitaa, rubika: panelMessages.siteContentAdmin.rubika, telegram: panelMessages.siteContentAdmin.telegram, facebook: panelMessages.siteContentAdmin.facebook, linkedin: panelMessages.siteContentAdmin.linkedin, x: panelMessages.siteContentAdmin.x };
const badgeNames: Record<string, string> = { enamad: panelMessages.siteContentAdmin.enamad, samandehi: panelMessages.siteContentAdmin.samandehi };

function Bilingual({ label, value, onChange, disabled }: { label: string; value: Text; onChange: (value: Text) => void; disabled: boolean }) {
  const panelText = useTranslations("panel.siteContentAdmin");
  return <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
    {(["fa", "en"] as const).map(lang => <TextField key={lang} fullWidth multiline size="small" disabled={disabled}
      label={`${label} · ${lang === "fa" ? panelText("label") : panelText("label2")}`} value={value[lang] ?? ""}
      helperText={!value[lang]?.trim() ? panelText("helperText") : undefined}
      slotProps={{ htmlInput: { dir: lang === "fa" ? "rtl" : "ltr" } }}
      onChange={event => onChange({ ...value, [lang]: event.target.value })} />)}
  </Stack>;
}

function ImageField({ label, value, onChange, onRemove, onError, disabled }: {
  label: string; value: string | null; onChange: (url: string) => void; onRemove?: () => void; onError: (message: string) => void; disabled: boolean;
}) {
  const panelText = useTranslations("panel.siteContentAdmin");
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setBusy(true);
    const body = new FormData();
    body.append("image", file);
    try {
      onChange((await apiClient<{ url: string }>(endpoint + "media", { ...options, method: "POST", body })).url);
    } catch {
      onError(panelText("imageField"));
    } finally {
      setBusy(false);
    }
  }
  return <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
    {value && <Box component="img" src={mediaUrl(value)} alt={label}
      sx={{ width: 96, height: 64, objectFit: "contain", bgcolor: "action.hover", borderRadius: 1 }} />}
    <Button component="label" variant="outlined" disabled={disabled || busy}>
      {busy ? panelText("button") : `${value ? panelText("button2") : panelText("button3")} ${label}`}
      <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void upload(file);
      }} />
    </Button>
    {onRemove && <Button color="error" disabled={disabled} onClick={onRemove}>{panelText("button4")}</Button>}
  </Stack>;
}

const Heading = ({ children }: { children: string }) => <Typography component="h2" variant="h6">{children}</Typography>;

export default function SiteContentAdmin() {
  const panelText = useTranslations("panel.siteContentAdmin");
  const { user } = useAuth();
  const canUpdate = hasPermission(user?.permissions, "pages.update");
  const [key, setKey] = useState<Key>("home");
  const [record, setRecord] = useState<Record_>();
  const [value, setValue] = useState<Content>();
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState<{ text: string; failed?: boolean }>();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);

  const apply = useCallback((result: Record_) => {
    setRecord(current => ({ ...result, candidates: result.candidates ?? current?.candidates }));
    setValue(result.draft);
  }, []);
  const load = useCallback(() => {
    setError(undefined);
    setRecord(undefined);
    setValue(undefined);
    apiClient<Record_>(endpoint + key, options).then(apply).catch(setError);
  }, [key, apply]);
  useEffect(load, [load]);

  const dirty = !!record && JSON.stringify(record.draft) !== JSON.stringify(value);
  const unpublished = !!record && JSON.stringify(record.draft) !== JSON.stringify(record.published);
  const fail = (text: string) => setNotice({ text, failed: true });

  async function send(publish: boolean) {
    if (!record || !value) return;
    setBusy(true);
    setNotice(undefined);
    try {
      apply(await apiClient<Record_>(endpoint + key + (publish ? "/publish" : ""), {
        ...options, method: publish ? "POST" : "PUT",
        body: JSON.stringify(publish ? { version: record.version } : { version: record.version, content: value }),
      }));
      setNotice({ text: publish ? panelText("text") : panelText("text2") });
    } catch (reason) {
      fail(reason instanceof ApiError ? Object.values(reason.errors ?? {})[0]?.[0] ?? reason.message : panelText("siteContentAdmin"));
    } finally {
      setBusy(false);
    }
  }

  const change = (patch: (draft: Content) => void) => setValue(current => {
    const next = structuredClone(current!);
    patch(next);
    return next;
  });
  const disabled = busy || !canUpdate;
  const text = (label: string, current: Text, set: (draft: Content, next: Text) => void) =>
    <Bilingual key={label} label={label} value={current} disabled={disabled} onChange={next => change(draft => set(draft, next))} />;

  function studioList(list: "designs" | "products", title: string, one: string) {
    return <PanelFormCard><Stack gap={2}>
      <Heading>{title}</Heading>
      {value!.studio[list].map((item, index) => <Stack key={item.id} gap={1} sx={{ borderBottom: 1, borderColor: "divider", pb: 2 }}>
        <ImageField label={panelText("label3")} value={item.image || null} disabled={disabled} onError={fail}
          onChange={url => change(draft => { draft.studio[list][index].image = url; })}
          onRemove={() => change(draft => { draft.studio[list].splice(index, 1); })} />
        {text(panelText("stack", { one: one }), item.name, (draft, next) => { draft.studio[list][index].name = next; })}
        {list === "products" && <Stack direction="row" gap={1}>
          {([["x", panelText("stack2")], ["y", panelText("stack3")], ["size", panelText("stack4")]] as const).map(([field, label]) =>
            <TextField key={field} type="number" size="small" label={label} disabled={disabled} value={item[field] ?? ""}
              slotProps={{ htmlInput: { min: 5, max: 95 } }}
              onChange={event => change(draft => { draft.studio[list][index][field] = Number(event.target.value); })} />)}
        </Stack>}
      </Stack>)}
      <Button disabled={disabled || value!.studio[list].length >= 20} onClick={() => change(draft => {
        draft.studio[list].push({ id: `${list}-${crypto.randomUUID().slice(0, 8)}`, image: "", name: { fa: "", en: "" },
          ...(list === "products" ? { x: 50, y: 50, size: 40 } : {}) });
      })}>{panelText("button5")} {one}</Button>
    </Stack></PanelFormCard>;
  }

  return <Stack gap={2} sx={{ pb: 4 }}>
    <Stack direction="row" gap={1} flexWrap="wrap">
      {hasPermission(user?.permissions, "panel.content.update") && hasPermission(user?.permissions, "designers.view") &&
        <Button href={PageUrls.WebsiteDashboard.Designers + "#seller-guide"}>{panelText("button6")}</Button>}
      {hasPermission(user?.permissions, "catalog.taxonomies.view") &&
        <Button href={PageUrls.WebsiteDashboard.CatalogTaxonomies}>{panelText("button7")}</Button>}
      {hasPermission(user?.permissions, "catalog.products.update") &&
        <Button href={PageUrls.WebsiteDashboard.EditorTools}>{panelText("button8")}</Button>}
    </Stack>
    <PanelLanguageTabs<Key> id="site-content" label={panelText("label4")} active={key} onChange={next => {
      if (dirty && !window.confirm(panelText("onChange"))) return;
      setNotice(undefined);
      setKey(next);
    }} languages={[{ code: "home", name: panelText("name") }, { code: "footer", name: panelText("name2") }, { code: "product", name: panelText("name3") }, { code: "designers", name: panelText("name4") }]} />
    <Box id={`site-content-panel-${key}`} role="tabpanel">
      {!record || !value || (key === "home") !== !!value.hero || (key === "product") !== !!value.benefits || (key === "designers") !== !!value.subtitle ? <PanelSectionState error={error} retry={load} /> : <Stack gap={2}>
        {key === "home" ? <>
          <PanelFormCard><Stack gap={2}>
            <Heading>{panelText("heading")}</Heading>
            {text(panelText("stack5"), value.hero.eyebrow, (d, v) => { d.hero.eyebrow = v; })}
            {text(panelText("title"), value.hero.titleLine1, (d, v) => { d.hero.titleLine1 = v; })}
            {text(panelText("stack6"), value.hero.titleAccent, (d, v) => { d.hero.titleAccent = v; })}
            {value.hero.benefits.map((item, i) => text(panelText("stack7", { value: i + 1 }), item, (d, v) => { d.hero.benefits[i] = v; }))}
            {text(panelText("stack8"), value.hero.speechBubble, (d, v) => { d.hero.speechBubble = v; })}
            {text(panelText("stack9"), value.hero.imageAlt, (d, v) => { d.hero.imageAlt = v; })}
            <Typography variant="subtitle2">{panelText("typography")}</Typography>
            {value.hero.slides.map((slide, i) => <ImageField key={i} label={panelText("label5", { value: i + 1 })} value={slide} disabled={disabled} onError={fail}
              onChange={url => change(d => { d.hero.slides[i] = url; })}
              onRemove={value.hero.slides.length > 1 ? () => change(d => { d.hero.slides.splice(i, 1); }) : undefined} />)}
            {value.hero.slides.length < 12 && <ImageField label={panelText("label6")} value={null} disabled={disabled} onError={fail}
              onChange={url => change(d => { d.hero.slides.push(url); })} />}
          </Stack></PanelFormCard>
          <PanelFormCard><Stack gap={2}>
            <Heading>{panelText("heading2")}</Heading>
            {value.steps.map((item, i) => text(panelText("stack10", { value: i + 1 }), item, (d, v) => { d.steps[i] = v; }))}
          </Stack></PanelFormCard>
          {studioList("designs", panelText("stack11"), panelText("stack12"))}
          {studioList("products", panelText("stack13"), panelText("stack14"))}
          <PanelFormCard><Stack gap={1}>
            <Heading>{panelText("heading3")}</Heading>
            {!record.candidates?.length && <Typography color="text.secondary">{panelText("typography2")}</Typography>}
            {record.candidates?.map(candidate => {
              const checked = value.featured.includes(candidate.id);
              return <Box key={candidate.id}>
                <FormControlLabel disabled={disabled || (!checked && (!!candidate.reason || value.featured.length >= 12))}
                  label={panelText("label7", { name: candidate.name, value2: candidate.products.toLocaleString("fa-IR") })}
                  control={<Checkbox checked={checked} onChange={() => change(d => {
                    d.featured = checked ? d.featured.filter(id => id !== candidate.id) : [...d.featured, candidate.id];
                  })} />} />
                {candidate.reason && <Typography variant="caption" color="text.secondary" display="block">{reasons[candidate.reason]}</Typography>}
              </Box>;
            })}
          </Stack></PanelFormCard>
          <PanelFormCard><Stack gap={2}>
            <Heading>{panelText("heading4")}</Heading>
            {text(panelText("title"), value.invitation.title, (d, v) => { d.invitation.title = v; })}
            {text(panelText("stack15"), value.invitation.description, (d, v) => { d.invitation.description = v; })}
            {text(panelText("stack16"), value.invitation.cta, (d, v) => { d.invitation.cta = v; })}
            <ImageField label={panelText("label8")} value={value.invitation.image} disabled={disabled} onError={fail}
              onChange={url => change(d => { d.invitation.image = url; })} />
            {value.invitation.image && <Button disabled={disabled} onClick={() => change(d => { d.invitation.image = null; })}>{panelText("button9")}</Button>}
          </Stack></PanelFormCard>
        </> : key === "designers" ? <PanelFormCard><Stack gap={2}>
          <Heading>{panelText("name4")}</Heading>
          {text(panelText("stack17"), value.subtitle, (d, v) => { d.subtitle = v; })}
          {text(panelText("stack18"), value.invitation.title, (d, v) => { d.invitation.title = v; })}
          {text(panelText("stack19"), value.invitation.description, (d, v) => { d.invitation.description = v; })}
          {text(panelText("stack16"), value.invitation.cta, (d, v) => { d.invitation.cta = v; })}
        </Stack></PanelFormCard> : key === "product" ? <>
          {productLists.map(([field, title, one]) => <PanelFormCard key={field}><Stack gap={2}>
            <Heading>{title}</Heading>
            {value[field].map((item, i) => <Stack key={i} gap={1}>
              {text(`${one} ${i + 1}`, item, (d, v) => { d[field][i] = { ...d[field][i], ...v }; })}
              {field === "benefits" && <FormControlLabel disabled={disabled} label={panelText("label9")}
                control={<Checkbox checked={!!value.benefits[i].ready_only} onChange={e => change(d => { d.benefits[i].ready_only = e.target.checked; })} />} />}
              <Button color="error" disabled={disabled} sx={{ alignSelf: "flex-start" }}
                onClick={() => change(d => { d[field].splice(i, 1); })}>{panelText("button4")}</Button>
            </Stack>)}
            <Button disabled={disabled || value[field].length >= 8}
              onClick={() => change(d => { d[field].push({ fa: "", en: "" }); })}>{panelText("button5")} {one}</Button>
          </Stack></PanelFormCard>)}
          <PanelFormCard><Stack gap={2}>
            <Heading>{panelText("heading5")}</Heading>
            {text(panelText("stack20"), value.print_guide ?? { fa: "", en: "" }, (d, v) => { d.print_guide = v; })}
          </Stack></PanelFormCard>
        </> : <PanelFormCard><Stack gap={2}>
          {text(panelText("stack21"), value.description, (d, v) => { d.description = v; })}
          {Object.entries(socialNames).map(([name, label]) => <TextField key={name} size="small" type="url" disabled={disabled}
            label={panelText("label10", { label: label })} helperText={panelText("helperText2")} value={value.social[name] ?? ""}
            slotProps={{ htmlInput: { dir: "ltr" } }} onChange={e => change(d => { d.social[name] = e.target.value || null; })} />)}
          {Object.entries(badgeNames).map(([name, label]) => <TextField key={name} size="small" type="url" disabled={disabled}
            label={panelText("label11", { label: label })} value={value.badges[name] ?? ""}
            slotProps={{ htmlInput: { dir: "ltr" } }} onChange={e => change(d => { d.badges[name] = e.target.value || null; })} />)}
        </Stack></PanelFormCard>}

        {notice && <Alert severity={notice.failed ? "error" : "success"}>{notice.text}</Alert>}
        <Stack direction="row" flexWrap="wrap" gap={1}>
          <Button variant="outlined" disabled={disabled || !dirty} onClick={() => void send(false)}>{panelText("button10")}</Button>
          <Button variant="contained" disabled={disabled || dirty || !unpublished} onClick={() => void send(true)}>{panelText("button11")}</Button>
          {key === "product" ? <Button disabled={dirty} onClick={() => setPreview(true)}>{panelText("button12")}</Button> : <>
            <Button href={key === "designers" ? "/designers/?preview=1" : "/?preview=1"} target="_blank" disabled={dirty}>{panelText("button13")}</Button>
            <Button href={key === "designers" ? "/en/designers/?preview=1" : "/en/?preview=1"} target="_blank" disabled={dirty}>{panelText("button14")}</Button>
          </>}
        </Stack>
        {key === "product" && <Dialog open={preview} onClose={() => setPreview(false)} fullWidth maxWidth="md">
          <DialogTitle>{panelText("dialogTitle")}</DialogTitle>
          <DialogContent>
            <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
              {(["fa", "en"] as const).map(lang => <Stack key={lang} flex={1} dir={lang === "fa" ? "rtl" : "ltr"} gap={1}>
                <Typography variant="h6">{lang === "fa" ? panelText("label") : "English"}</Typography>
                {productLists.map(([key, label]) => <Box key={key}>
                  <Typography fontWeight={700}>{label}</Typography>
                  {value[key].map((item, index) => <Typography key={index}>
                    {item[lang] || item.fa} {!item[lang]?.trim() && panelText("typography3")}
                    {"ready_only" in item && item.ready_only && panelText("typography4")}
                  </Typography>)}
                </Box>)}
                <Typography fontWeight={700}>{panelText("heading5")}</Typography>
                <Typography sx={{ whiteSpace: "pre-wrap" }}>{value.print_guide?.[lang] || value.print_guide?.fa}</Typography>
              </Stack>)}
            </Stack>
          </DialogContent>
          <DialogActions><Button onClick={() => setPreview(false)}>{panelText("close")}</Button></DialogActions>
        </Dialog>}
        {dirty && <Typography variant="caption">{panelText("typography5")}</Typography>}
      </Stack>}
    </Box>
  </Stack>;
}
