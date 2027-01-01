import { useState, useEffect } from 'react';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import apiClient from '@/lib/api-client';
import { hasPermission } from '@/lib/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { adminEndpoint, auth, type GuideText, type Lesson } from '@/services/sellerService';
import fa from '@/dictionaries/fa/common.json';
import en from '@/dictionaries/en/common.json';
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

type Bilingual = { fa: GuideText; en: GuideText };
type Terms = { version: number; body: string; body_en?: string; effective_at: string };
type Guidance = { terms_history: Terms[]; versions: { id: number; published: boolean; created_at: string }[]; draft?: Bilingual; published?: Bilingual; fee: number; terms: Terms };
const headings = { cta: panelMessages.sellerGuideAdmin.cta, how: panelMessages.sellerGuideAdmin.how, why: panelMessages.sellerGuideAdmin.why, faq: panelMessages.sellerGuideAdmin.faq,
  designers: panelMessages.sellerGuideAdmin.designers, seeAll: panelMessages.sellerGuideAdmin.seeAll };
const groups = { steps: panelMessages.sellerGuideAdmin.steps, benefits: panelMessages.sellerGuideAdmin.benefits, questions: panelMessages.sellerGuideAdmin.questions, answers: panelMessages.sellerGuideAdmin.answers };

function guideHeadings(source: typeof fa.seller) {
  const { title, intro, cta, how, why, faq, designers, seeAll } = source;
  return { title, intro, cta, how, why, faq, designers, seeAll };
}

export default function SellerGuideAdmin() {
  const panelText = useTranslations("panel.sellerGuideAdmin");
  const { user } = useAuth();
  const content = hasPermission(user?.permissions, 'panel.content.update');
  const prices = hasPermission(user?.permissions, 'panel.prices.update');
  const [values, setValues] = useState<Bilingual>();
  const [amount, setAmount] = useState('');
  const [history, setHistory] = useState<Guidance>();
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(false);
  const [opened, setOpened] = useState(false);
  useEffect(() => setOpened(window.location.hash === "#seller-guide"), []);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!content && !prices) return;
    if (!content) {
      apiClient<{ fee: number }>('/v1/seller-guide?locale=fa', { publicRequest: true }).then(d => setAmount(String(d.fee)));
      return;
    }
    apiClient<Guidance>(adminEndpoint + '/guide', auth).then(data => {
      const current = data.draft ?? data.published;
      setValues({
        fa: { ...fa.seller.defaults, ...guideHeadings(fa.seller), ...current?.fa, terms: data.draft?.fa.terms ?? data.terms?.body },
        en: { ...en.seller.defaults, ...guideHeadings(en.seller), ...current?.en, terms: data.draft?.en?.terms ?? data.terms?.body_en },
      });
      setAmount(String(data.fee));
      setHistory(data);
    }).catch(() => setMessage(panelText("sellerGuideAdmin")));
  }, [content, prices]);
  if (!content && !prices) return null;
  async function send(fee: boolean, published = false) {
    setBusy(true);
    try {
      const result = await apiClient<Guidance>(adminEndpoint + (fee ? '/registration-fee' : '/guide'), {
        ...auth, method: fee ? 'PUT' : 'POST', body: JSON.stringify(fee ? { amount: Number(amount) } : { ...values, published, revision: history?.versions[0]?.id ?? 0 }),
      });
      if (!fee) setHistory(result);
      setMessage(fee ? panelText("sellerGuideAdmin2") : published ? panelText("sellerGuideAdmin3") : panelText("sellerGuideAdmin4"));
    } catch { setMessage(panelText("sellerGuideAdmin5")); }
    finally { setBusy(false); }
  }
  function field(key: Exclude<keyof GuideText, "lessons">, label: string, index?: number) {
    if (!values) return null;
    return <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} key={key + String(index)}>
      {(['fa', 'en'] as const).map(lang => {
        const value = values[lang][key];
        const text = Array.isArray(value) ? value[index!] : value;
        return preview ? <Typography key={lang} sx={{ flex: 1, whiteSpace: 'pre-wrap' }}>{text || panelText("typography")}</Typography>
          : <TextField key={lang} fullWidth multiline label={label + ' · ' + (lang === 'fa' ? panelText("label") : panelText("label2"))}
            value={text ?? ''} slotProps={{ htmlInput: { dir: lang === 'fa' ? 'rtl' : 'ltr' } }} helperText={!text?.trim() && panelText("typography")} onChange={event => {
              const next = event.target.value;
              setValues({ ...values, [lang]: { ...values[lang], [key]: Array.isArray(value) ? value.map((s, j) => j === index ? next : s) : next } });
            }} />;
      })}
    </Stack>;
  }
  return <Paper id="seller-guide" variant="outlined" sx={{ p: 2 }}>
    <Stack gap={2}>
      {prices && <Stack direction="row" gap={1}>
        <TextField label={panelText("label3")} type="number" value={amount} onChange={e => setAmount(e.target.value)} />
        <Button disabled={busy || !amount || Number(amount) < 0} onClick={() => void send(true)}>{panelText("button")}</Button>
      </Stack>}
      {content && values && <details open={opened} onToggle={event => setOpened(event.currentTarget.open)}>
        <summary>{panelText("summary")} {history?.terms?.version}</summary>
        <Stack gap={2} sx={{ mt: 2 }}>
          {field('title', panelText("title"))}{field('intro', panelText("stack"))}
          {Object.entries(headings).map(([key, title]) => field(key as keyof typeof headings, title))}
          {Object.entries(groups).map(([key, title]) => <Box key={key}>
            <Typography variant="h6">{title}</Typography>
            <Stack gap={1}>{values.fa[key as keyof typeof groups].map((_, i) => field(key as keyof typeof groups, title, i))}</Stack>
          </Box>)}
          {field('terms', panelText("stack2"))}
          <details>
            <summary>{panelText("summary2")}</summary>
            {history?.terms_history.map(row => <details key={row.version}>
              <summary>{panelText("summary3")} {row.version} · {new Date(row.effective_at).toLocaleDateString('fa-IR')}</summary>
              <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
                <Typography flex={1} sx={{ whiteSpace: 'pre-wrap' }}>{row.body}</Typography>
                <Typography flex={1} dir="ltr" sx={{ whiteSpace: 'pre-wrap' }}>{row.body_en || panelText("typography")}</Typography>
              </Stack>
            </details>)}
          </details>
          <details>
            <summary>{panelText("summary4")}</summary>
            {history?.versions.map(row => <Typography key={row.id}>
              {row.id} · {row.published ? panelText("typography2") : panelText("typography3")} · {new Date(row.created_at).toLocaleString('fa-IR')}
            </Typography>)}
          </details>
          <Typography variant="h6">{panelText("typography4")}</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
          {(['fa', 'en'] as const).map(lang => {
            const lessons = values[lang].lessons ?? [];
            const update = (next: Lesson[]) => setValues({ ...values, [lang]: { ...values[lang], lessons: next } });
            return <Stack key={lang} spacing={2} flex={1} minWidth={0}>
              <Typography>{lang === 'fa' ? panelText("label") : panelText("label2")}</Typography>
              {lessons.map((lesson, index) => <Stack key={index} spacing={1}>
                {(['title', 'description', 'url'] as const).map(key => preview
                  ? <Typography key={key}>{lesson[key] || panelText("typography")}</Typography>
                  : <TextField key={key} label={{ title: panelText("title"), description: panelText("description"), url: panelText("url") }[key]}
                    helperText={!lesson[key]?.trim() && panelText("typography")} multiline={key === 'description'} value={lesson[key]} onChange={event =>
                      update(lessons.map((row, i) => i === index ? { ...row, [key]: event.target.value } : row))} />)}
                {!preview && <Button onClick={() => update(lessons.filter((_, i) => i !== index))}>{panelText("button2")}</Button>}
              </Stack>)}
              {!preview && <Button disabled={lessons.length >= 50} onClick={() => update([...lessons, { title: '', description: '', url: '' }])}>{panelText("button3")}</Button>}
            </Stack>;
          })}
          </Stack>
          <Stack direction="row" gap={1}>
            <Button onClick={() => setPreview(!preview)}>{preview ? panelText("edit") : panelText("button4")}</Button>
            <Button disabled={busy} onClick={() => void send(false)}>{panelText("button5")}</Button>
            <Button disabled={busy || !values.fa.terms?.trim()} variant="contained" onClick={() => {
              if (values.fa.terms !== history?.terms?.body || (values.en.terms || '') !== (history?.terms?.body_en || '')) {
                if (!window.confirm(panelText("onClick"))) return;
              }
              void send(false, true);
            }}>{panelText("button6")}</Button>
          </Stack>
        </Stack>
      </details>}
      {message && <Alert severity="info">{message}</Alert>}
    </Stack>
  </Paper>;
}
