"use client";

import AddIcon from "@mui/icons-material/Add";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import { Alert, Button, IconButton, Menu, MenuItem, Paper, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/contexts/AuthContext";
import AddressDialog from "./AddressDialog";
import type { AddressCreated, AddressList, AddressProvince, SavedAddress } from "./addressTypes";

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
  const [menu, setMenu] = useState<{ anchor: HTMLElement; address: SavedAddress }>();
  const [editing, setEditing] = useState<SavedAddress>();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setMenu(undefined);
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

  async function removeAddress(address: SavedAddress) {
    if (!window.confirm(t("confirmDelete"))) return;
    setFailed(false);
    try {
      const result = await apiClient<{ data: AddressList }>(endpoint + "/addresses/" + address.id, {
        method: "DELETE", requiresAuth: true,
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
              const recipient = address.recipient_is_other ? address.recipient_name : user?.full_name;
              const line = [
                address.address_line,
                address.plate && !address.no_plate && t("plateValue", { plate: address.plate }),
                address.unit && t("unitValue", { unit: address.unit }),
              ].filter(Boolean).join(locale === "fa" ? "، " : ", ");
              return (
                <Paper key={address.id} component="li" variant="outlined" sx={{ p: 2 }}>
                  <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                    <Stack spacing={0.75} sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      <Typography sx={{ whiteSpace: "pre-wrap" }}>{line}</Typography>
                      <Typography variant="body2" color="text.secondary">{recipient}</Typography>
                    </Stack>
                    <IconButton aria-label={t("addressActions", { address: address.address_line })}
                      aria-haspopup="menu" aria-expanded={menu?.address.id === address.id}
                      onClick={event => setMenu({ anchor: event.currentTarget, address })}
                      sx={{ flexShrink: 0, color: "var(--danger)" }}>
                      <MoreVertIcon />
                    </IconButton>
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        ) : <Typography color="text.secondary">{t("empty")}</Typography>}
      </Stack>
      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(undefined)}>
        <MenuItem onClick={() => {
          setEditing(menu?.address);
          setMenu(undefined);
          setOpen(true);
        }}>{t("edit")}</MenuItem>
        <MenuItem sx={{ color: "var(--danger)" }} onClick={() => {
          setMenu(undefined);
          if (menu) void removeAddress(menu.address);
        }}>{t("delete")}</MenuItem>
      </Menu>
      {open && book && locations && <AddressDialog address={editing} locations={locations} requiredIdentity={book.required_identity}
        onClose={() => setOpen(false)} onSaved={onSaved} />}
    </Paper>
  );
}
