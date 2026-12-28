'use client';
import { useState, useEffect } from 'react';
import { Alert, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { call, queue, type Topic } from '@/services/studioWorks';

export default function Page() {
  const [items, setItems] = useState<Topic[]>([]);
  const [kind, setKind] = useState('style');
  const [fa, setFa] = useState('');
  const [en, setEn] = useState('');
  const [merge, setMerge] = useState('');
  const [into, setInto] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = queue + '/topics';
  useEffect(() => { call<Topic[]>(path).then(setItems).catch(() => setError(true)); }, [path]);
  const list = items.filter(item => item.kind === kind);
  async function save(data: object) {
    setBusy(true);
    setError(false);
    try {
      setItems(await call<Topic[]>(path, { kind, ...data }));
      setFa(''); setEn(''); setMerge(''); setInto('');
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <Stack gap={2}>
    <Typography variant="h5">سبک‌ها و موضوع‌ها</Typography>
    {error && <Alert severity="error">مجوز، نام تکراری یا گزینه‌های ادغام را بررسی کنید.</Alert>}
    <TextField select label="نوع" value={kind} onChange={e => { setKind(e.target.value); setMerge(''); setInto(''); }}>
      <MenuItem value="style">سبک</MenuItem><MenuItem value="topic">موضوع</MenuItem>
    </TextField>
    {list.map(item => <Typography key={item.id}>{item.fa} · {item.en}</Typography>)}
    <TextField label="نام فارسی" value={fa} onChange={e => setFa(e.target.value)} />
    <TextField label="نام انگلیسی" value={en} onChange={e => setEn(e.target.value)} />
    <Button disabled={busy || !fa.trim() || !en.trim()} onClick={() => save({ fa, en })}>افزودن</Button>
    <TextField select label="ادغام مورد" value={merge} onChange={e => setMerge(e.target.value)}>
      {list.map(item => <MenuItem key={item.id} value={item.id}>{item.fa}</MenuItem>)}
    </TextField>
    <TextField select label="در مورد" value={into} onChange={e => setInto(e.target.value)}>
      {list.map(item => <MenuItem key={item.id} value={item.id}>{item.fa}</MenuItem>)}
    </TextField>
    <Button disabled={busy || !merge || !into || merge === into} onClick={() => save({ merge: Number(merge), into: Number(into) })}>ادغام</Button>
  </Stack>;
}
