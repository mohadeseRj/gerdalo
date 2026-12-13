"use client";

import dynamic from "next/dynamic";
import { useMemo, useState, type FormEvent } from "react";
import {
  Alert, Autocomplete, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, Stack, TextField, Typography, useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useLocale, useTranslations } from "next-intl";
import apiClient, { ApiError } from "@/lib/api-client";
import {
  identityFields, locationName, type AddressCity, type AddressCreated,
  type AddressProvince, type IdentityField, type MapPoint,
} from "./addressTypes";

const AddressMap = dynamic(() => import("./AddressMap"), {
  ssr: false,
  loading: () => <Box sx={{ minHeight: 280, display: "grid", placeItems: "center" }}><CircularProgress size={26} /></Box>,
});

const postalFields = ["address_line", "plate", "unit", "postal_code"] as const;
const recipientFields = ["recipient_name", "recipient_phone"] as const;
type Field = IdentityField | (typeof postalFields)[number] | (typeof recipientFields)[number];

const lengths: Record<Field, number> = {
  first_name: 100, last_name: 100, national_id: 10, address_line: 500,
  plate: 20, unit: 20, postal_code: 10, recipient_name: 200, recipient_phone: 13,
};

type Props = {
  locations: AddressProvince[];
  requiredIdentity: IdentityField[];
  onClose: () => void;
  onSaved: (result: AddressCreated) => void;
};

export default function AddressDialog({ locations, requiredIdentity, onClose, onSaved }: Props) {
  const t = useTranslations("common.accountAddresses");
  const locale = useLocale();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const [step, setStep] = useState<"location" | "details">("location");
  const [province, setProvince] = useState<AddressProvince | null>(null);
  const [city, setCity] = useState<AddressCity | null>(null);
  const [point, setPoint] = useState<MapPoint | null>(null);
  const [missingIdentity, setMissingIdentity] = useState(requiredIdentity);
  const [details, setDetails] = useState<Partial<Record<Field, string>>>({});
  const [otherRecipient, setOtherRecipient] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const ordered = useMemo(() => {
    const compare = new Intl.Collator(locale).compare;
    return locations.map((item) => ({
      ...item, cities: [...item.cities].sort((a, b) => compare(locationName(a, locale), locationName(b, locale))),
    })).sort((a, b) => compare(locationName(a, locale), locationName(b, locale)));
  }, [locations, locale]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!province || !city || !point || saving) return;
    if (step === "location") {
      setStep("details");
      return;
    }

    setErrors(undefined);
    setFailed(false);
    setSaving(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const { data } = await apiClient<{ data: AddressCreated }>(`/${locale}/v1/account/addresses`, {
        method: "POST", requiresAuth: true, disable401Redirect: true,
        body: JSON.stringify({ ...form, province_id: province.id, city_id: city.id, ...point, recipient_is_other: otherRecipient }),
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
          setDetails((previous) => ({ ...previous, [name]: event.target.value }));
          setErrors((previous) => previous && { ...previous, [name]: [] });
        }}
        multiline={name === "address_line"} minRows={name === "address_line" ? 2 : undefined}
        type={name === "recipient_phone" ? "tel" : "text"}
        sx={{ gridColumn: name === "address_line" ? "1 / -1" : undefined }}
        slotProps={{ htmlInput: {
          maxLength: lengths[name], dir: numeric ? "ltr" : undefined,
          inputMode: name === "recipient_phone" ? "tel" : numeric ? "numeric" : undefined,
        } }} />
    );
  }

  const grid = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" } };
  const locationError = !!(errors?.city_id || errors?.province_id || errors?.latitude || errors?.longitude);

  return (
    <Dialog open fullWidth fullScreen={fullScreen} maxWidth="sm" onClose={() => { if (!saving) onClose(); }}
      aria-labelledby="add-address-title">
      <Box component="form" onSubmit={submit} sx={{ display: "flex", flexDirection: "column", minHeight: 0, height: "100%" }}>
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
                    onChange={(_, selected) => { setProvince(selected); setCity(null); setPoint(null); setErrors(undefined); }}
                    renderInput={(params) => <TextField {...params} label={t("province")} required />} />
                  <Autocomplete options={province?.cities ?? []} value={city} disabled={!province} getOptionKey={(option) => option.id}
                    getOptionLabel={(item) => locationName(item, locale)} isOptionEqualToValue={(a, b) => a.id === b.id}
                    onChange={(_, selected) => { setCity(selected); setPoint(null); setErrors(undefined); }}
                    renderInput={(params) => <TextField {...params} label={t("city")} required />} />
                </Box>
                {city && (
                  <>
                    <Typography color="text.secondary" role="status">{t(point ? "pointSelected" : "mapInstruction")}</Typography>
                    <AddressMap key={city.id} city={city} point={point} onSelect={setPoint} />
                  </>
                )}
              </>
            ) : (
              <>
                {!!missingIdentity.length && <Box sx={grid}>{missingIdentity.map(field)}</Box>}
                <Box sx={grid}>{postalFields.map(field)}</Box>
                <FormControlLabel control={<Checkbox checked={otherRecipient} disabled={saving}
                  onChange={(_, checked) => setOtherRecipient(checked)} />} label={t("otherRecipient")} />
                {otherRecipient && <Box sx={grid}>{recipientFields.map(field)}</Box>}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" disabled={saving}
            onClick={() => step === "details" ? setStep("location") : onClose()}>{t(step === "details" ? "back" : "cancel")}</Button>
          <Button type="submit" variant="contained" loading={saving} disabled={!province || !city || !point}>
            {t(step === "location" ? "confirmLocation" : "save")}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
