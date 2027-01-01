"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Alert, Autocomplete, Button, Checkbox, FormControlLabel, LinearProgress, MenuItem, Radio, RadioGroup, Stack, TextField, Typography,
} from "@mui/material";
import { BirthDatePicker } from "@/components/common/JalaliDatePicker";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import { Link } from "@/i18n/routing";
import apiClient, { ApiError } from "@/lib/api-client";
import { normalizeNumber } from "@/lib/marketplace-format";
import { PageUrls } from "@/lib/pages";
import PaymentLinkBox from "./PaymentLinkBox";
import { day, endpoint, failure, number, plain } from "./shared";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const base = `${endpoint}/manual`;
const NEW = "new";

type City = { id: number; name: string };
type Options = { stopped: string | null; minutes: number; locations: { id: number; name: string; cities: City[] }[] };
type Found = { id: number; name: string; phone: string | null };
type Customer = Found & {
  missing: string[];
  addresses: { id: number; city_id: number; line: string; recipient: string | null }[];
  designs: { id: string; name: string }[];
};
type Product = { id: number; name: string; variants: { id: number; label: string; stock: number }[] };
type PackProduct = Product & { packs: { id: number; name: string; price: number }[] };
type Line = { product_id?: number; variant_id?: number; project_id?: string; pack_id?: number; urgent?: boolean; quantity: string; title: string };
type Method = {
  id: number; kind: "post" | "courier"; name: string; cost: number; from: string | null; to: string | null;
  days: { date: string; closed: boolean; slots: { key: string; from: string; to: string; full: boolean }[] }[];
};
type Review = {
  missing: string[];
  lines: { index: number; problem: string | null; max?: number; unit?: number; total?: number }[];
  goods: number; discount: number; shipping: number | null; payable: number;
  packs: number; urgent: number; rush: number | null;
  methods: Method[]; method_id: number | null; date: string | null; slot: string | null;
  problem: "blocked" | "address" | "method" | "slot" | null;
};
type Made = { id: number; url: string; total: number; expires_at: string };

const IDENTITY: Record<string, string> = {
  first_name: panelMessages.manualOrder.name, last_name: panelMessages.manualOrder.last_name, national_id: panelMessages.manualOrder.national_id, birth_date: panelMessages.manualOrder.birth_date, gender: panelMessages.manualOrder.gender, contact_email: panelMessages.manualOrder.contact_email,
};
const LINE_PROBLEMS: Record<string, string> = {
  stock: panelMessages.manualOrder.stock, unavailable: panelMessages.manualOrder.unavailable, stopped: panelMessages.manualOrder.stopped,
  design: panelMessages.manualOrder.design, price: panelMessages.manualOrder.price, pack: panelMessages.manualOrder.pack, rush: panelMessages.manualOrder.rush,
};
const PROBLEMS: Record<string, string> = {
  blocked: panelMessages.manualOrder.blocked, address: panelMessages.manualOrder.address,
  method: panelMessages.manualOrder.method, slot: panelMessages.manualOrder.slot,
};
const newAddress = {
  province_id: "", city_id: "", address_line: "", postal_code: "", plate: "", unit: "", no_plate: false,
  recipient_is_other: false, recipient_name: "", recipient_phone: "",
};

/** One lookup box: waits for typing to pause and drops late answers. */
function useSearch<T>(path: string, term: string, min: number) {
  const [result, setResult] = useState<{ term: string; data: T[] }>();
  useEffect(() => {
    if (term.trim().length < min) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiClient<{ data: T[] }>(`${base}/${path}?q=${encodeURIComponent(term.trim())}`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
        .then(answer => setResult({ term, data: answer.data })).catch(() => { if (!controller.signal.aborted) setResult({ term, data: [] }); });
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [path, term, min]);
  return term.trim().length >= min && result?.term === term ? result.data : undefined;
}

/** "Manual order" (F-380): customer, goods, address and delivery, then the payment link. */
export default function ManualOrder() {
  const panelText = useTranslations("panel.manualOrder");
  const [options, setOptions] = useState<Options>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [term, setTerm] = useState("");
  const [customer, setCustomer] = useState<Customer>();
  const [phone, setPhone] = useState("");
  const [isNew, setNew] = useState(false);
  const [identity, setIdentity] = useState<Record<string, string>>({});
  const [lines, setLines] = useState<Line[]>([]);
  const [productTerm, setProductTerm] = useState("");
  const [packTerm, setPackTerm] = useState("");
  const [packProduct, setPackProduct] = useState<PackProduct>();
  const [packVariant, setPackVariant] = useState<number | "">("");
  const [pack, setPack] = useState<number | "">("");
  const [urgent, setUrgent] = useState(false);
  const [product, setProduct] = useState<Product>();
  const [variant, setVariant] = useState<number | "">("");
  const [addressId, setAddressId] = useState("");
  const [address, setAddress] = useState(newAddress);
  const [delivery, setDelivery] = useState<{ method_id?: number; date?: string; slot?: string }>({});
  const [locale, setLocale] = useState("fa");
  const [review, setReview] = useState<{ for: string; data: Review }>();
  const [reviewFailed, setReviewFailed] = useState<{ for: string; text: string }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [made, setMade] = useState<Made>();

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Options>(`${base}/options`, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setOptions).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  const customers = useSearch<Found>("customers", customer || isNew ? "" : term, 3);
  const products = useSearch<Product>("products", productTerm, 2);
  const packProducts = useSearch<PackProduct>("packs", packTerm, 2);

  const usingNew = isNew || addressId === NEW;
  // Everything the price and the delivery depend on; an answer for an older form is never shown.
  const payload = useMemo(() => ({
    ...(customer ? { customer_id: customer.id } : isNew ? { phone } : {}),
    lines: lines.map(({ title: _, quantity, ...line }) => ({ ...line, quantity: Number(quantity) || 0 })),
    ...(usingNew ? address.city_id ? { address: { city_id: Number(address.city_id) } } : {} : addressId ? { address_id: Number(addressId) } : {}),
    ...delivery,
  }), [customer, isNew, phone, lines, usingNew, address.city_id, addressId, delivery]);
  const mark = JSON.stringify(payload);
  const ready = (!!customer || isNew) && lines.length > 0 && lines.every(line => Number(line.quantity) > 0);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      apiClient<Review>(`${base}/review`, { method: "POST", requiresAuth: true, body: mark, signal: controller.signal })
        .then(data => { setReview({ for: mark, data }); setReviewFailed(undefined); })
        .catch(error => { if (!controller.signal.aborted) setReviewFailed({ for: mark, text: failure(error) }); });
    }, 400);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [mark, ready, retry]);

  // One key per content: pressing again after a lost answer finds the same order.
  const body = JSON.stringify({ ...payload, address: usingNew ? address : undefined, identity, locale });
  const key = useMemo(() => crypto.randomUUID(), [body]);

  if (!options) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;
  const current = ready && review?.for === mark ? review.data : undefined;
  // The last answer keeps the delivery choices on screen while a new one is on its way.
  const shown = current ?? (ready ? review?.data : undefined);
  const missing = isNew ? Object.keys(IDENTITY) : customer?.missing ?? [];
  const method = shown?.methods.find(item => item.id === (delivery.method_id ?? shown.method_id));
  const days = method?.days.filter(item => !item.closed) ?? [];
  const slots = days.find(item => item.date === delivery.date)?.slots ?? [];
  const cities = options.locations.find(item => item.id === Number(address.province_id))?.cities ?? [];
  const fieldError = (name: string) => errors[name]?.[0];
  const mobile = normalizeNumber(term).replace(/^(\+98|0098|98)(?=9)/, "0");

  function reset() {
    setCustomer(undefined); setNew(false); setPhone(""); setTerm(""); setIdentity({}); setAddressId(""); setAddress(newAddress);
    setDelivery({}); setLines([]); setUrgent(false); setReview(undefined); setMessage(""); setErrors({});
  }

  async function choose(found: Found) {
    setMessage("");
    try {
      const next = await apiClient<Customer>(`${base}/customers/${found.id}`, { requiresAuth: true, cache: "no-store" });
      setCustomer(next);
      setAddressId(next.addresses.length ? String(next.addresses[0].id) : NEW);
    } catch (error) {
      setMessage(failure(error));
    }
  }

  function addLine() {
    const chosen = product!.variants.find(item => item.id === variant)!;
    setLines(value => value.some(line => line.variant_id === chosen.id && line.product_id === product!.id) ? value
      : [...value, { product_id: product!.id, variant_id: chosen.id, quantity: "1", title: `${product!.name} · ${chosen.label}` }]);
    setVariant("");
  }

  function addPack() {
    const chosen = packProduct!.variants.find(item => item.id === packVariant)!;
    const design = packProduct!.packs.find(item => item.id === pack)!;
    setLines(value => value.some(line => line.variant_id === chosen.id && line.pack_id === design.id) ? value
      : [...value, { variant_id: chosen.id, pack_id: design.id, urgent, quantity: "1", title: `${packProduct!.name} · ${chosen.label} · ${design.name}` }]);
    setPackVariant("");
  }

  async function create() {
    setBusy(true);
    setMessage("");
    setErrors({});
    try {
      setMade(await apiClient<Made>(base, {
        method: "POST", requiresAuth: true,
        body: JSON.stringify({ ...JSON.parse(body), key, expected: current!.payable }),
      }));
    } catch (error) {
      const known = error instanceof ApiError ? error : undefined;
      if (known?.code === "sales_stopped") {
        setOptions(value => value && { ...value, stopped: known.message });
      } else if (known?.errors) {
        setErrors(known.errors);
        setMessage(panelText("manualOrder"));
      } else if (known?.code && PROBLEMS[known.code]) {
        setMessage(PROBLEMS[known.code]);
      } else if (known?.code === "changed") {
        setMessage(panelText("manualOrder2"));
      } else if (known?.code === "stock") {
        setMessage(panelText("manualOrder3"));
      } else {
        setMessage(failure(error));
      }
      setRetry(value => value + 1);
    } finally {
      setBusy(false);
    }
  }

  const section = (title: string, children: React.ReactNode) => <PanelFormCard>
    <Stack spacing={2}><Typography component="h2" variant="h6">{title}</Typography>{children}</Stack>
  </PanelFormCard>;
  const columns = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" } };
  const input = (name: keyof typeof newAddress, label: string, numeric = false) => <TextField label={label} value={address[name]}
    error={!!fieldError(name)} helperText={fieldError(name)}
    onChange={event => setAddress({ ...address, [name]: numeric ? normalizeNumber(event.target.value) : event.target.value })} />;

  if (made) return <Stack spacing={3}>
    <Alert severity="success">{panelText("alert")} {plain.format(made.id)} {panelText("alert2")}</Alert>
    <PanelFormCard><PaymentLinkBox url={made.url} expires={made.expires_at} total={made.total} /></PanelFormCard>
    <Stack direction="row" gap={1} flexWrap="wrap" useFlexGap>
      <Button component={Link} href={`${PageUrls.WebsiteDashboard.Orders}${made.id}/`} variant="contained">{panelText("button")}</Button>
      <Button onClick={() => { setMade(undefined); reset(); }}>{panelText("button2")}</Button>
    </Stack>
  </Stack>;

  return <Stack spacing={3}>
    {options.stopped && <Alert severity="warning">{panelText("alert3")} {options.stopped}</Alert>}

    {section(panelText("stack"), <>
      {customer || isNew ? <Stack direction="row" gap={2} alignItems="center" flexWrap="wrap">
        <Typography>{customer ? `${customer.name || panelText("typography")} · ${customer.phone ?? panelText("typography2")}` : panelText("typography3", { phone: phone })}</Typography>
        <Button onClick={reset}>{panelText("button3")}</Button>
      </Stack> : <>
        <TextField label={panelText("label")} value={term} onChange={event => setTerm(event.target.value)} />
        {customers?.map(found => <Button key={found.id} variant="outlined" onClick={() => void choose(found)} sx={{ justifyContent: "flex-start" }}>
          {found.name || panelText("typography")} · {found.phone ?? panelText("typography2")}
        </Button>)}
        {customers && !customers.length && <Alert severity="info"
          action={/^09\d{9}$/.test(mobile) ? <Button onClick={() => { setNew(true); setPhone(mobile); setAddressId(NEW); }}>{panelText("action")}</Button> : undefined}>

         {panelText("alert4")}{!/^09\d{9}$/.test(mobile) && panelText("alert5")}
        </Alert>}
      </>}
      {fieldError("phone") && <Alert severity="error">{fieldError("phone")}</Alert>}
      {missing.length > 0 && <>
        <Typography variant="body2">{panelText("typography4")}</Typography>
        <Stack sx={columns}>
          {missing.map(name => name === "birth_date"
            ? <Stack key={name}><BirthDatePicker locale="fa" label={IDENTITY[name]} value={identity[name] ?? ""} error={!!fieldError(name)}
              helperText={fieldError(name)} onChange={value => setIdentity(current => ({ ...current, [name]: value }))} size="medium" /></Stack>
            : <TextField key={name} label={IDENTITY[name]} value={identity[name] ?? ""} select={name === "gender"}
              error={!!fieldError(name)} helperText={fieldError(name)}
              onChange={event => setIdentity({ ...identity, [name]: event.target.value })}>
              {name === "gender" && [<MenuItem key="female" value="female">{panelText("menuItem")}</MenuItem>, <MenuItem key="male" value="male">{panelText("menuItem2")}</MenuItem>]}
            </TextField>)}
        </Stack>
      </>}
    </>)}

    {section(panelText("stack2"), <>
      <Autocomplete options={products ?? []} value={product ?? null} filterOptions={items => items}
        getOptionLabel={item => item.name} isOptionEqualToValue={(a, b) => a.id === b.id}
        noOptionsText={productTerm.trim().length < 2 ? panelText("noOptionsText") : products ? panelText("noOptionsText2") : panelText("noOptionsText3")}
        onInputChange={(_, value, reason) => { if (reason === "input") setProductTerm(value); }}
        onChange={(_, value) => { setProduct(value ?? undefined); setVariant(value?.variants.length === 1 ? value.variants[0].id : ""); }}
        renderInput={params => <TextField {...params} label={panelText("label2")} />} />
      {product && <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <TextField select label={panelText("label3")} value={variant} onChange={event => setVariant(Number(event.target.value))} fullWidth>
          {product.variants.map(item => <MenuItem key={item.id} value={item.id}>{item.label} {panelText("menuItem3")} {number.format(item.stock)})</MenuItem>)}
        </TextField>
        <Button variant="outlined" disabled={variant === ""} onClick={addLine} sx={{ flexShrink: 0 }}>{panelText("button4")}</Button>
      </Stack>}
      {customer && customer.designs.length > 0 && <TextField select label={panelText("label4")} value=""
        onChange={event => {
          const design = customer.designs.find(item => item.id === event.target.value)!;
          setLines(value => value.some(line => line.project_id === design.id) ? value
            : [...value, { project_id: design.id, quantity: "1", title: panelText("title", { name: design.name }) }]);
        }}>
        {customer.designs.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
      </TextField>}
      <Typography variant="body2" fontWeight={700}>{panelText("typography5")}</Typography>
      <Autocomplete options={packProducts ?? []} value={packProduct ?? null} filterOptions={items => items}
        getOptionLabel={item => item.name} isOptionEqualToValue={(a, b) => a.id === b.id}
        noOptionsText={packTerm.trim().length < 2 ? panelText("noOptionsText4") : packProducts ? panelText("noOptionsText5") : panelText("noOptionsText3")}
        onInputChange={(_, value, reason) => { if (reason === "input") setPackTerm(value); }}
        onChange={(_, value) => {
          setPackProduct(value ?? undefined);
          setPackVariant(value?.variants.length === 1 ? value.variants[0].id : "");
          setPack(value?.packs.length === 1 ? value.packs[0].id : "");
        }}
        renderInput={params => <TextField {...params} label={panelText("label5")} />} />
      {packProduct && <>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <TextField select label={panelText("label3")} value={packVariant} onChange={event => setPackVariant(Number(event.target.value))} fullWidth>
            {packProduct.variants.map(item => <MenuItem key={item.id} value={item.id}>{item.label} {panelText("menuItem3")} {number.format(item.stock)})</MenuItem>)}
          </TextField>
          <TextField select label={panelText("label6")} value={pack} onChange={event => setPack(Number(event.target.value))} fullWidth>
            {packProduct.packs.map(item => <MenuItem key={item.id} value={item.id}>{item.name} · {number.format(item.price)} {panelText("toman")}</MenuItem>)}
          </TextField>
        </Stack>
        <FormControlLabel label={panelText("label7")} control={<Checkbox checked={urgent} onChange={(_, checked) => setUrgent(checked)} />} />
        <Button variant="outlined" disabled={packVariant === "" || pack === ""} onClick={addPack} sx={{ alignSelf: "flex-start" }}>{panelText("button5")}</Button>
      </>}
      {lines.map((line, index) => {
        const priced = shown?.lines.find(item => item.index === index);
        return <Stack key={line.project_id ?? `${line.product_id}-${line.variant_id}-${line.pack_id}`} spacing={0.5}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
            <Typography sx={{ flex: 1, overflowWrap: "anywhere" }}>{line.title}</Typography>
            <TextField label={panelText("label8")} value={line.quantity} size="small" sx={{ width: 110 }} inputMode="numeric"
              onChange={event => setLines(lines.map((item, i) => i === index ? { ...item, quantity: normalizeNumber(event.target.value).replace(/\D/g, "") } : item))} />
            {current && priced?.total !== undefined && <Typography>{number.format(priced.total)} {panelText("toman")}</Typography>}
            <Button color="error" onClick={() => setLines(lines.filter((_, i) => i !== index))}>{panelText("delete")}</Button>
          </Stack>
          {current && priced?.problem && <Alert severity="error">
            {LINE_PROBLEMS[priced.problem] ?? panelText("alert6")}{priced.problem === "stock" && priced.max ? panelText("alert7", { max: number.format(priced.max) }) : ""}
          </Alert>}
        </Stack>;
      })}
    </>)}

    {(customer || isNew) && section(panelText("stack3"), <>
      {customer && customer.addresses.length > 0 && <RadioGroup value={addressId}
        onChange={event => { setAddressId(event.target.value); setDelivery({}); }}>
        {customer.addresses.map(item => <FormControlLabel key={item.id} value={String(item.id)} control={<Radio />}
          label={`${item.line}${item.recipient ? panelText("label9", { recipient: item.recipient }) : ""}`} />)}
        <FormControlLabel value={NEW} control={<Radio />} label={panelText("label10")} />
      </RadioGroup>}
      {usingNew && <>
        <Stack sx={columns}>
          <TextField select label={panelText("label11")} value={address.province_id}
            onChange={event => { setAddress({ ...address, province_id: event.target.value, city_id: "" }); setDelivery({}); }}>
            {options.locations.map(item => <MenuItem key={item.id} value={String(item.id)}>{item.name}</MenuItem>)}
          </TextField>
          <Autocomplete options={cities} value={cities.find(item => item.id === Number(address.city_id)) ?? null}
            getOptionLabel={item => item.name} disabled={!cities.length}
            onChange={(_, value) => { setAddress({ ...address, city_id: value ? String(value.id) : "" }); setDelivery({}); }}
            renderInput={params => <TextField {...params} label={panelText("label12")} error={!!fieldError("city_id")} helperText={fieldError("city_id")} />} />
          {input("address_line", panelText("stack4"))}
          {input("postal_code", panelText("stack5"), true)}
          {!address.no_plate && input("plate", panelText("stack6"))}
          {input("unit", panelText("stack7"))}
        </Stack>
        <FormControlLabel label={panelText("label13")} control={<Checkbox checked={address.no_plate}
          onChange={(_, checked) => setAddress({ ...address, no_plate: checked })} />} />
        <FormControlLabel label={panelText("label14")} control={<Checkbox checked={address.recipient_is_other}
          onChange={(_, checked) => setAddress({ ...address, recipient_is_other: checked })} />} />
        {address.recipient_is_other && <Stack sx={columns}>
          {input("recipient_name", panelText("stack8"))}
          {input("recipient_phone", panelText("stack9"), true)}
        </Stack>}
        <Typography variant="body2" color="text.secondary">{panelText("typography6")}</Typography>
      </>}
    </>)}

    {shown && shown.lines.length > 0 && section(panelText("stack10"), <>
      {!shown.methods.length ? <Alert severity="info">{shown.problem === "address" ? panelText("alert8") : panelText("alert9")}</Alert> : <>
        <RadioGroup value={method?.id ?? ""} onChange={event => setDelivery({ method_id: Number(event.target.value) })}>
          {shown.methods.map(item => <FormControlLabel key={item.id} value={item.id} control={<Radio />}
            label={`${item.name} · ${item.cost ? panelText("label15", { cost: number.format(item.cost) }) : panelText("label16")}${item.kind === "post" ? panelText("label17", { value: day(item.from!), value2: day(item.to!) }) : ""}`} />)}
        </RadioGroup>
        {method?.kind === "courier" && <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <TextField select label={panelText("label18")} value={days.some(item => item.date === delivery.date) ? delivery.date : ""} fullWidth
            onChange={event => setDelivery({ method_id: method.id, date: event.target.value })}>
            {days.map(item => <MenuItem key={item.date} value={item.date}>{day(item.date)}</MenuItem>)}
          </TextField>
          <TextField select label={panelText("label19")} value={slots.some(item => item.key === delivery.slot) ? delivery.slot : ""} fullWidth disabled={!slots.length}
            onChange={event => setDelivery({ ...delivery, method_id: method.id, slot: event.target.value })}>
            {slots.map(item => <MenuItem key={item.key} value={item.key} disabled={item.full}>{item.from} {panelText("menuItem4")} {item.to}{item.full ? panelText("menuItem5") : ""}</MenuItem>)}
          </TextField>
        </Stack>}
      </>}
    </>)}

    {section(panelText("stack11"), <>
      {!ready ? <Typography color="text.secondary">{panelText("typography7")}</Typography>
        : reviewFailed?.for === mark ? <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>{panelText("retry")}</Button>}>{reviewFailed.text}</Alert>
          : !current ? <LinearProgress aria-label={panelText("arialabel")} />
            : <>
              <Typography>{panelText("typography8")} {number.format(current.goods)} {panelText("toman")}{current.discount > 0 && panelText("typography9", { discount: number.format(current.discount) })}</Typography>
              {current.packs > 0 && <Typography>{panelText("typography10")} {number.format(current.packs)} {panelText("toman")}</Typography>}
              {current.urgent > 0 && <Typography>{panelText("typography11")} {number.format(current.urgent)} {panelText("toman")}</Typography>}
              <Typography>{panelText("typography12")} {current.shipping === null ? "—" : panelText("typography13", { shipping: number.format(current.shipping) })}</Typography>
              <Typography fontWeight={700}>{panelText("typography14")} {number.format(current.payable)} {panelText("toman")}</Typography>
              {current.problem && <Alert severity="info">{PROBLEMS[current.problem]}</Alert>}
            </>}
      <TextField select label={panelText("label20")} value={locale} onChange={event => setLocale(event.target.value)} sx={{ maxWidth: 280 }}>
        <MenuItem value="fa">{panelText("menuItem6")}</MenuItem>
        <MenuItem value="en">{panelText("menuItem7")}</MenuItem>
      </TextField>
      {message && <Alert severity="error">{message}</Alert>}
      <Typography variant="body2" color="text.secondary">

       {panelText("typography15")} {number.format(options.minutes)} {panelText("typography16")}
      </Typography>
      <Button variant="contained" sx={{ alignSelf: "flex-start" }} onClick={() => void create()}
        disabled={busy || !!options.stopped || !current || !!current.problem}>{panelText("button6")}</Button>
    </>)}
  </Stack>;
}
