"use client";

import AddIcon from "@mui/icons-material/Add";
import { Alert, Box, Button, Paper, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/contexts/AuthContext";
import AddressDialog from "./AddressDialog";
import { locationName, type AddressCreated, type AddressList, type AddressProvince, type SavedAddress } from "./addressTypes";

export default function AccountAddresses() {
  const t = useTranslations("common.accountAddresses");
  const locale = useLocale();
  const { user, loading, refreshUser } = useAuth();
  const userId = user?.id;
  const endpoint = `/${locale}/v1/account`;
  const [book, setBook] = useState<AddressList>();
  const [locations, setLocations] = useState<AddressProvince[]>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState<SavedAddress>();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setBook(undefined);
    setLocations(undefined);
    setLoadError(false);
    setOpen(false);
    setSaved(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    const options = { requiresAuth: true, signal: abort.signal, disable401Redirect: true };
    Promise.all([
      apiClient<{ data: AddressList }>(`${endpoint}/addresses`, { ...options, cache: "no-store" }),
      apiClient<{ data: AddressProvince[] }>(`${endpoint}/address-locations`, options),
    ]).then(([addresses, geography]) => {
      if (abort.signal.aborted) return;
      setBook(addresses.data);
      setLocations(geography.data);
    }).catch(() => { if (!abort.signal.aborted) setLoadError(true); });
    return () => abort.abort();
  }, [endpoint, userId, loading, retry]);

  function onSaved({ address, required_identity }: AddressCreated) {
    setBook(current => current && {
      addresses: [address, ...current.addresses.filter(item => item.id !== address.id)
        .map(item => address.is_default ? { ...item, is_default: false } : item)],
      required_identity,
    });
    setOpen(false);
    setSaved(true);
    void refreshUser();
  }

  async function manage(address: SavedAddress, remove: boolean) {
    if (remove && !window.confirm(t("confirmDelete"))) return;
    setFailed(false);
    try {
      const result = await apiClient<{ data: AddressList }>(endpoint + "/addresses/" + address.id + (remove ? "" : "/default"), {
        method: remove ? "DELETE" : "PUT", requiresAuth: true,
      });
      setBook(result.data);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <Stack direction={{ xs: "column", sm: "row" }} gap={2} alignItems={{ xs: "start", sm: "center" }} justifyContent="space-between">
          <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
          <Button variant="contained" startIcon={<AddIcon />} disabled={!book || !locations}
            onClick={() => { setEditing(undefined); setOpen(true); setSaved(false); }}>{t("add")}</Button>
        </Stack>
        {failed && <Alert severity="error">{t("error")}</Alert>}
        {saved && <Alert severity="success">{t("saved")}</Alert>}
        {loadError ? (
          <Alert severity="error" action={<Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>{t("error")}</Alert>
        ) : !book || !locations ? <Typography role="status">{t("loading")}</Typography> : book.addresses.length ? (
          <Stack component="ul" spacing={2} sx={{ listStyle: "none", m: 0, p: 0 }}>
            {book.addresses.map((address) => {
              const province = locations.find((item) => item.id === address.province_id);
              const city = province?.cities.find((item) => item.id === address.city_id);
              return (
                <Paper key={address.id} component="li" variant="outlined" sx={{ p: 2 }}>
                  <Stack spacing={0.75}>
                    {province && city && <Typography component="h2" fontWeight={700}>{t("location", {
                      province: locationName(province, locale), city: locationName(city, locale),
                    })}</Typography>}
                    <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{address.address_line}</Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, color: "text.secondary" }}>
                      <Typography variant="body2">{address.no_plate ? t("noPlate") : t("plateValue", { plate: address.plate ?? "" })}</Typography>
                      {address.unit && <Typography variant="body2">{t("unitValue", { unit: address.unit })}</Typography>}
                      <Typography variant="body2">{t("fields.postal_code")} <bdi>{address.postal_code}</bdi></Typography>
                    </Box>
                    {address.is_default && <Typography fontWeight={700}>{t("default")}</Typography>}
                    <Typography variant="body2">
                      {t("recipientValue", { name: address.recipient_is_other ? address.recipient_name ?? "" : user?.full_name ?? "" })} <bdi>{address.recipient_is_other ? address.recipient_phone : user?.phone}</bdi>
                    </Typography>
                    <Stack direction="row" flexWrap="wrap">
                      <Button onClick={() => { setEditing(address); setOpen(true); }}>{t("edit")}</Button>
                      <Button color="error" onClick={() => void manage(address, true)}>{t("delete")}</Button>
                      {!address.is_default && <Button onClick={() => void manage(address, false)}>{t("makeDefault")}</Button>}
                    </Stack>
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        ) : <Typography color="text.secondary">{t("empty")}</Typography>}
      </Stack>
      {open && book && locations && <AddressDialog address={editing} locations={locations} requiredIdentity={book.required_identity}
        onClose={() => setOpen(false)} onSaved={onSaved} />}
    </Paper>
  );
}
