'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, Paper, Slider, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { prices, type PriceRates, type Simulation, type Tier } from '@/services/priceService';
import { ApiError } from '@/lib/api-client';

const labels = { production: 'تولید', design: 'طراحی', platform: 'پلتفرم', packaging: 'بسته‌بندی' };
const sections = ['production', 'design', 'platform', 'packaging'] as const;
const format = (amount: number | null) => amount === null ? '—' : amount.toLocaleString('fa');
const first = [{ from: 1, amount: 0 }];

export function editRates(rates?: PriceRates | null): PriceRates {
  const production = rates?.production.length ? rates.production : first;
  const aligned = production.map(({ from }) => ({ from, amount: 0 }));
  return {
    production, design: rates?.design.length ? rates.design : aligned,
    platform: rates?.platform.length ? rates.platform : aligned,
    packaging: rates?.packaging.length ? rates.packaging : aligned,
    rate: rates?.rate ?? null, factor: rates?.factor ?? 100, include_print: rates?.include_print ?? false,
    additions: rates?.additions ?? {},
  };
}

type Props = {
  id: number; rates: PriceRates; variants: { key: string; name: string }[];
  disabled: boolean; printFee?: number; onChange: (value: PriceRates) => void;
  onApply: () => void; busy?: boolean;
};

export default function PriceEditor({ id, rates, variants, disabled, printFee, onChange, onApply, busy }: Props) {
  const [quantity, setQuantity] = useState(1);
  const [factor, setFactor] = useState(100);
  const [selected, setSelected] = useState('');
  const key = variants.some(v => v.key === selected) ? selected : variants[0]?.key;
  const [result, setResult] = useState<Simulation>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined);
    setError('');
    if (rates.rate === null || !quantity) return;
    const timer = setTimeout(() => {
      prices.simulate(id, { rates, quantity, factor, key, print_fee: printFee }, controller.signal)
        .then(setResult).catch(reason => {
          if (!controller.signal.aborted) setError(reason instanceof ApiError
            ? Object.values(reason.errors ?? {}).flat()[0] ?? reason.message : 'محاسبهٔ قیمت انجام نشد.');
        });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [rates, id, quantity, factor, key, printFee]);

  function update(section: typeof sections[number], tiers: Tier[]) {
    const next = { ...rates, [section]: tiers };
    if (section === 'production') {
      next.packaging = tiers.map(({ from }, i) => ({ from, amount: rates.packaging[i]?.amount ?? 0 }));
    }
    onChange(next);
  }

  const line = result?.quote.lines[0];
  return <Stack gap={2}>
    <Typography variant="body2">مبالغ به تومان است. هر پله تا یک عدد پیش از شروع پلهٔ بعد ادامه دارد. پلهٔ آخر سقف ندارد.</Typography>
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" sx={{ minWidth: 620 }}>
        <TableHead><TableRow><TableCell>تیراژ</TableCell>{sections.map(s => <TableCell key={s}>{labels[s]}</TableCell>)}</TableRow></TableHead>
        <TableBody>{Array.from(new Set(sections.flatMap(s => rates[s].map(t => t.from)))).sort((a, b) => a - b).map(from =>
          <TableRow key={from}><TableCell>{format(from)} به بالا</TableCell>
            {sections.map(s => <TableCell key={s}>{format(rates[s].filter(t => t.from <= from).at(-1)?.amount ?? null)}</TableCell>)}
          </TableRow>)}</TableBody>
      </Table>
    </TableContainer>
    <Stack gap={2} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2,minmax(0,1fr))' } }}>
      {sections.map(section => <Paper key={section} variant="outlined" sx={{ p: 2 }}>
        <Stack gap={1.5}>
          <Typography fontWeight={700}>{labels[section]}</Typography>
          {rates[section].map((tier, i) => <Stack key={i} direction="row" gap={1} alignItems="center">
            <TextField size="small" label="از تعداد" type="number" value={tier.from} disabled={disabled || !i || section === 'packaging'}
              onChange={event => update(section, rates[section].map((t, j) => i === j ? { ...t, from: Number(event.target.value) } : t))} />
            <TextField size="small" label="مبلغ" type="number" value={tier.amount} disabled={disabled}
              onChange={event => update(section, rates[section].map((t, j) => i === j ? { ...t, amount: Number(event.target.value) } : t))} />
            {i > 0 && section !== 'packaging' && <Button disabled={disabled} onClick={() => {
              const next = rates[section].filter((_, j) => i !== j);
              if (section === 'production') onChange({ ...rates, production: next, packaging: rates.packaging.filter((_, j) => j !== i) });
              else update(section, next);
            }}>حذف</Button>}
          </Stack>)}
          {section !== 'packaging' && <Button disabled={disabled} onClick={() => update(section, [
            ...rates[section], { from: rates[section].at(-1)!.from + 1, amount: 0 },
          ])}>افزودن پله</Button>}
        </Stack>
      </Paper>)}
    </Stack>
    <TextField label="نرخ ترکیبی مالیات و درگاه (درصد)" type="number" value={rates.rate === null ? '' : rates.rate / 100}
      disabled={disabled} onChange={event => onChange({ ...rates, rate: event.target.value === '' ? null : Math.round(Number(event.target.value) * 100) })} />
    <Typography>ضریب تولید {format(rates.factor / 100)}</Typography>
    <Slider aria-label="ضریب تولید" min={70} max={300} step={1} disabled={disabled} value={rates.factor}
      onChange={(_, value) => onChange({ ...rates, factor: Number(value) })} />
    {rates.factor > 200 && <Alert severity="warning">بازهٔ ویژه ۲٫۵ تا ۳ با تأیید مدیر و احراز هویت کامل است. بالاتر از ۲٫۵ تعریف مدل جدید را بررسی کنید.</Alert>}
    <FormControlLabel label="ضریب تولید شامل تعرفهٔ چاپ هم شود" control={<Checkbox disabled={disabled} checked={rates.include_print}
      onChange={event => onChange({ ...rates, include_print: event.target.checked })} />} />
    {variants.map(v => <TextField key={v.key} label={'مبلغ اضافهٔ ' + v.name} value={rates.additions[v.key] ?? 0} type="number"
      disabled={disabled} onChange={event => onChange({ ...rates, additions: { ...rates.additions, [v.key]: Number(event.target.value) } })} />)}
    <Typography variant="h6">شبیه‌ساز</Typography>
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
      {variants.length > 0 && <TextField select label="ترکیب" value={key} onChange={event => setSelected(event.target.value)}>
        {variants.map(v => <MenuItem key={v.key} value={v.key}>{v.name}</MenuItem>)}
      </TextField>}
      <TextField label="تعداد" type="number" value={quantity} onChange={event => setQuantity(Number(event.target.value))} />
      <TextField label="ضریب طراح" type="number" value={factor / 100} onChange={event => setFactor(Math.round(Number(event.target.value) * 100))} />
    </Stack>
    {error && <Alert severity="error">{error}</Alert>}
    {rates.rate === null && <Alert severity="warning">نرخ ترکیبی را وارد کنید.</Alert>}
    {result && line && <Stack gap={1}>
      <Table size="small">
        <TableHead><TableRow><TableCell>هر واحد</TableCell><TableCell>قیمت نمایشی به خریدار</TableCell><TableCell>درآمد خالص تسویه</TableCell></TableRow></TableHead>
        <TableBody>{(['production', 'design', 'platform'] as const).map(s =>
          <TableRow key={s}><TableCell>{labels[s]}</TableCell><TableCell>{format(line.display[s])}</TableCell><TableCell>{format(line.net[s])}</TableCell></TableRow>)}
          <TableRow><TableCell>بسته‌بندی و هزینهٔ متغیر</TableCell><TableCell>—</TableCell><TableCell>{format(line.net.packaging + line.net.variable)}</TableCell></TableRow>
        </TableBody>
      </Table>
      <Typography fontWeight={700}>قیمت واحد {format(line.unit)} · جمع {format(result.quote.total)} تومان</Typography>
      <Alert severity="info">قیمت یک عدد با ضریب طراح یک، از {format(result.old)} به {format(result.new)} تومان · {format(result.affected)} محصول متأثر</Alert>
    </Stack>}
    <Button variant="contained" disabled={disabled || busy || !result} onClick={onApply}>اعمال</Button>
  </Stack>;
}
