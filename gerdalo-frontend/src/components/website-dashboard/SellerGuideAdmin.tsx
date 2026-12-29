import { useState, useEffect } from 'react';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import apiClient from '@/lib/api-client';
import { hasPermission } from '@/lib/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { adminEndpoint, auth, type GuideText, type Lesson } from '@/services/sellerService';
import fa from '@/dictionaries/fa/common.json';
import en from '@/dictionaries/en/common.json';

type Bilingual = { fa: GuideText; en: GuideText };
type Guidance = { draft?: Bilingual; published?: Bilingual; fee: number; terms: { body: string; body_en?: string; version: number } };
const groups = { steps: 'مراحل', benefits: 'مزایا', questions: 'پرسش‌ها', answers: 'پاسخ‌ها' };

export default function SellerGuideAdmin() {
  const { user } = useAuth();
  const content = hasPermission(user?.permissions, 'panel.content.update');
  const prices = hasPermission(user?.permissions, 'panel.prices.update');
  const [values, setValues] = useState<Bilingual>();
  const [amount, setAmount] = useState('');
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(false);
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
        fa: current?.fa ?? { ...fa.seller.defaults, title: fa.seller.title, intro: fa.seller.intro, terms: data.terms.body },
        en: current?.en ?? { ...en.seller.defaults, title: en.seller.title, intro: en.seller.intro, terms: data.terms.body_en },
      });
      setAmount(String(data.fee));
      setVersion(data.terms.version);
    }).catch(() => setMessage('دریافت اطلاعات انجام نشد.'));
  }, [content, prices]);
  if (!content && !prices) return null;
  async function send(fee: boolean, published = false) {
    setBusy(true);
    try {
      const result = await apiClient<Guidance>(adminEndpoint + (fee ? '/registration-fee' : '/guide'), {
        ...auth, method: fee ? 'PUT' : 'POST', body: JSON.stringify(fee ? { amount: Number(amount) } : { ...values, published }),
      });
      if (result.terms) setVersion(result.terms.version);
      setMessage(fee ? 'تعرفه ثبت شد.' : published ? 'راهنما منتشر شد.' : 'پیش‌نویس ثبت شد.');
    } catch { setMessage('ثبت انجام نشد. متن‌ها و مبلغ را بررسی کنید.'); }
    finally { setBusy(false); }
  }
  function field(key: Exclude<keyof GuideText, "lessons">, label: string, index?: number) {
    if (!values) return null;
    return <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} key={key + String(index)}>
      {(['fa', 'en'] as const).map(lang => {
        const value = values[lang][key];
        const text = Array.isArray(value) ? value[index!] : value;
        return preview ? <Typography key={lang} sx={{ flex: 1, whiteSpace: 'pre-wrap' }}>{text || 'ترجمه ندارد'}</Typography>
          : <TextField key={lang} fullWidth multiline label={label + ' · ' + (lang === 'fa' ? 'فارسی' : 'انگلیسی')}
            value={text ?? ''} helperText={!text && 'ترجمه ندارد'} onChange={event => {
              const next = event.target.value;
              setValues({ ...values, [lang]: { ...values[lang], [key]: Array.isArray(value) ? value.map((s, j) => j === index ? next : s) : next } });
            }} />;
      })}
    </Stack>;
  }
  return <Paper variant="outlined" sx={{ p: 2 }}>
    <Stack gap={2}>
      {prices && <Stack direction="row" gap={1}>
        <TextField label="هزینهٔ ثبت‌نام (تومان)" type="number" value={amount} onChange={e => setAmount(e.target.value)} />
        <Button disabled={busy || !amount || Number(amount) < 0} onClick={() => void send(true)}>ثبت تعرفه</Button>
      </Stack>}
      {content && values && <details>
        <summary>راهنمای طراحان و قوانین · نسخهٔ {version}</summary>
        <Stack gap={2} sx={{ mt: 2 }}>
          {field('title', 'عنوان')}{field('intro', 'معرفی')}
          {Object.entries(groups).map(([key, title]) => <Box key={key}>
            <Typography variant="h6">{title}</Typography>
            <Stack gap={1}>{values.fa[key as keyof typeof groups].map((_, i) => field(key as keyof typeof groups, title, i))}</Stack>
          </Box>)}
          {field('terms', 'قوانین')}
          <Typography variant="h6">آموزش استودیو</Typography>
          {(['fa', 'en'] as const).map(lang => {
            const lessons = values[lang].lessons ?? [];
            const update = (next: Lesson[]) => setValues({ ...values, [lang]: { ...values[lang], lessons: next } });
            return <Stack key={lang} spacing={2}>
              <Typography>{lang === 'fa' ? 'فارسی' : 'انگلیسی'}</Typography>
              {lessons.map((lesson, index) => <Stack key={index} spacing={1}>
                {(['title', 'description', 'url'] as const).map(key => preview
                  ? <Typography key={key}>{lesson[key]}</Typography>
                  : <TextField key={key} label={{ title: 'عنوان', description: 'توضیح', url: 'لینک ویدئو یا آموزش' }[key]}
                    multiline={key === 'description'} value={lesson[key]} onChange={event =>
                      update(lessons.map((row, i) => i === index ? { ...row, [key]: event.target.value } : row))} />)}
                {!preview && <Button onClick={() => update(lessons.filter((_, i) => i !== index))}>حذف آموزش</Button>}
              </Stack>)}
              {!preview && <Button disabled={lessons.length >= 50} onClick={() => update([...lessons, { title: '', description: '', url: '' }])}>افزودن آموزش</Button>}
            </Stack>;
          })}
          <Stack direction="row" gap={1}>
            <Button onClick={() => setPreview(!preview)}>{preview ? 'ویرایش' : 'پیش‌نمایش'}</Button>
            <Button disabled={busy} onClick={() => void send(false)}>ذخیرهٔ پیش‌نویس</Button>
            <Button disabled={busy} variant="contained" onClick={() => void send(false, true)}>انتشار</Button>
          </Stack>
        </Stack>
      </details>}
      {message && <Alert severity="info">{message}</Alert>}
    </Stack>
  </Paper>;
}
