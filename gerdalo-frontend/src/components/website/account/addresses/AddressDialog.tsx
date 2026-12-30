"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Alert, Autocomplete, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, Stack, TextField, Typography, useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useLocale, useTranslations } from "next-intl";
import apiClient, { ApiError } from "@/lib/api-client";
import { nationalIdDigits } from "@/lib/marketplace-format";
import {
  identityFields, locationName, type AddressCity, type AddressCreated,
  type AddressProvince, type IdentityField, type MapPoint, type SavedAddress,
} from "./addressTypes";

const AddressMap = dynamic(() => import("./AddressMap"), {
  ssr: false,
  loading: () => <Box sx={{ minHeight: 280, display: "grid", placeItems: "center" }}><CircularProgress size={26} /></Box>,
});

class MapBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const postalFields = ["address_line", "plate", "unit", "postal_code"] as const;
const recipientFields = ["recipient_name", "recipient_phone"] as const;
type Field = IdentityField | (typeof postalFields)[number] | (typeof recipientFields)[number];

const lengths: Record<Field, number> = {
  first_name: 100, last_name: 100, national_id: 10, address_line: 500,
  plate: 20, unit: 20, postal_code: 10, recipient_name: 200, recipient_phone: 13,
};

type Props = {
  address?: SavedAddress;
  locations: AddressProvince[];
  requiredIdentity: IdentityField[];
  onClose: () => void;
  onSaved: (result: AddressCreated) => void;
};

export default function AddressDialog({ locations, requiredIdentity, onClose, onSaved, address }: Props) {
  const t = useTranslations("common.accountAddresses");
  const locale = useLocale();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const [step, setStep] = useState<"location" | "details">(address ? "details" : "location");
  const [noPlate, setNoPlate] = useState(!!address?.no_plate);
  const [outside, setOutside] = useState(false);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [province, setProvince] = useState<AddressProvince | null>(locations.find(item => item.id === address?.province_id) ?? null);
  const [city, setCity] = useState<AddressCity | null>(province?.cities.find(item => item.id === address?.city_id) ?? null);
  const [point, setPoint] = useState<MapPoint | null>(address?.latitude != null && address.longitude != null ? { latitude: address.latitude, longitude: address.longitude } : null);
  const [missingIdentity, setMissingIdentity] = useState<IdentityField[]>(requiredIdentity.filter(field => field !== "national_id"));
  const [details, setDetails] = useState<Partial<Record<Field, string>>>({ ...address, plate: address?.plate ?? "", unit: address?.unit ?? "" });
  const [otherRecipient, setOtherRecipient] = useState(!!address?.recipient_is_other);
  const [errors, setErrors] = useState<Record<string, string[]>>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const ordered = useMemo(() => {
    const compare = new Intl.Collator(locale).compare;
    return locations.map((item) => ({
      ...item, cities: [...item.cities].sort((a, b) => compare(locationName(a, locale), locationName(b, locale))),
    })).sort((a, b) => compare(locationName(a, locale), locationName(b, locale)));
  }, [locations, locale]);

  const showMap = step === "location" && !!city && !mapUnavailable;

  function skipMap() {
    setPoint(null);
    setMapUnavailable(true);
    setStep("details");
  }

  useEffect(() => {
    if (!showMap || mapReady) return;
    const timeout = window.setTimeout(skipMap, 10000);
    return () => window.clearTimeout(timeout);
  }, [showMap, mapReady, city]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!province || !city || saving) return;
    if (step === "location") {
      if (showMap && (!mapReady || !point || outside)) return;
      setStep("details");
      return;
    }

    setErrors(undefined);
    setFailed(false);
    setSaving(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const { data } = await apiClient<{ data: AddressCreated }>(`/${locale}/v1/account/addresses${address ? "/" + address.id : ""}`, {
        method: address ? "PUT" : "POST", requiresAuth: true, disable401Redirect: true,
        body: JSON.stringify({ ...form, province_id: province.id, city_id: city.id, ...point, no_plate: noPlate, recipient_is_other: otherRecipient }),
      });
      onSaved(data);
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        const validation = error.errors;
        setErrors(validation);
        setMissingIdentity((current) => identityFields.filter((field) => current.includes(field) || validation?.[field]));
        if (validation?.city_id || validation?.province_id || validation?.latitude || validation?.longitude) {
          setPoint(null);
          setStep("location");
        }
      } else {
        setFailed(true);
      }
    } finally {
      setSaving(false);
    }
  }

  function field(name: Field) {
    const numeric = name === "national_id" || name === "postal_code" || name === "recipient_phone";
    return (
      <TextField key={name} name={name} label={t(`fields.${name}`)} value={details[name] ?? ""}
        required={name !== "unit"} disabled={saving} error={!!errors?.[name]?.length}
        helperText={errors?.[name]?.length ? t(`fieldErrors.${name}`) : undefined}
        onChange={(event) => {
          const value = name === "national_id" ? nationalIdDigits(event.target.value) : event.target.value;
          setDetails((previous) => ({ ...previous, [name]: value }));
          setErrors((previous) => previous && { ...previous, [name]: [] });
        }}
        multiline={name === "address_line"} minRows={name === "address_line" ? 2 : undefined}
        type={name === "recipient_phone" ? "tel" : "text"}
        sx={{ gridColumn: name === "address_line" ? "1 / -1" : undefined }}
        slotProps={{ htmlInput: {
          maxLength: name === "national_id" ? undefined : lengths[name], dir: numeric ? "ltr" : undefined,
          inputMode: name === "recipient_phone" ? "tel" : numeric ? "numeric" : undefined,
        } }} />
    );
  }

  const grid = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" } };
  const locationError = !!(errors?.city_id || errors?.province_id || errors?.latitude || errors?.longitude);

  return (
    <Dialog open fullWidth fullScreen={fullScreen && showMap} maxWidth="md"
      slotProps={{ paper: { sx: { maxWidth: { sm: 960 }, height: { sm: showMap ? "min(780px, calc(100% - 64px))" : "auto" } } } }}
      onClose={() => { if (!saving) onClose(); }}
      aria-labelledby="add-address-title">
      <Box component="form" onSubmit={submit} sx={{ display: "flex", flexDirection: "column", minHeight: 0, height: showMap ? "100%" : "auto" }}>
        <DialogTitle id="add-address-title">{t(step === "location" ? "locationStep" : "detailsStep")}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5}>
            {failed && <Alert severity="error">{t("error")}</Alert>}
            {step === "location" ? (
              <>
                {locationError && <Alert severity="error">{t("locationError")}</Alert>}
                <Box sx={grid}>
                  <Autocomplete options={ordered} value={province} getOptionKey={(option) => option.id}
                    getOptionLabel={(item) => locationName(item, locale)} isOptionEqualToValue={(a, b) => a.id === b.id}
                    onChange={(_, selected) => { setProvince(selected); setCity(null); setPoint(null); setOutside(false); setMapUnavailable(false); setMapReady(false); setErrors(undefined); }}
                    renderInput={(params) => <TextField {...params} label={t("province")} required />} />
                  <Autocomplete options={province?.cities ?? []} value={city} disabled={!province} getOptionKey={(option) => option.id}
                    getOptionLabel={(item) => locationName(item, locale)} isOptionEqualToValue={(a, b) => a.id === b.id}
                    onChange={(_, selected) => { setCity(selected); setPoint(null); setOutside(false); setMapUnavailable(false); setMapReady(false); setErrors(undefined); }}
                    renderInput={(params) => <TextField {...params} label={t("city")} required />} />
                </Box>
                {showMap && city && (
                  <>
                    <Typography color="text.secondary" role="status">{t(point ? "pointSelected" : "mapInstruction")}</Typography>
                    <MapBoundary onError={skipMap}>
                      <AddressMap key={city.id} city={city} cities={locations.flatMap(item => item.cities)}
                        point={point} onSelect={setPoint} onOutside={setOutside}
                        onReady={() => setMapReady(true)} onLoadError={skipMap} />
                    </MapBoundary>
                    <Button onClick={() => { setPoint(null); setStep("details"); }}>{t("withoutMap")}</Button>
                  </>
                )}
              </>
            ) : (
              <>
                {province && city && <Typography>{t("location", { province: locationName(province, locale), city: locationName(city, locale) })}</Typography>}
                {!otherRecipient && !!missingIdentity.length && <Box sx={grid}>{missingIdentity.map(field)}</Box>}
                <Box sx={grid}>{postalFields.filter(name => name !== "plate" || !noPlate).map(field)}</Box>
                <FormControlLabel control={<Checkbox checked={noPlate} onChange={(_, checked) => setNoPlate(checked)} />} label={t("noPlate")} />
                <FormControlLabel control={<Checkbox checked={!otherRecipient} disabled={saving}
                  onChange={(_, checked) => setOtherRecipient(!checked)} />} label={t("otherRecipient")} />
                {otherRecipient && <Box sx={grid}>{recipientFields.map(field)}</Box>}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" disabled={saving}
            onClick={() => step === "details" ? setStep("location") : onClose()}>{t(step === "location" ? "cancel" : "back")}</Button>
          <Button type="submit" variant="contained" loading={saving} disabled={!province || !city || (showMap && (!mapReady || !point || outside))}>
            {t(step === "details" ? "save" : showMap ? "confirmLocation" : "continue")}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
