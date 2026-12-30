import { useState } from "react";
import { apiClient } from "@/lib/api-client";
import { Alert, Typography } from "@mui/material";
import { Button, Dialog, DialogContent, DialogTitle, IconButton, Stack, TextField } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { useRouter } from "@/lib/router";
import { PageUrls } from "@/lib/pages";
import { hasPermission } from "@/lib/permissions";
import { normalizeInput } from "@/lib/marketplace-format";

export default function PanelSearch({ permissions }: { permissions?: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{id: number; first_name: string; last_name: string; phone: string}[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const users = hasPermission(permissions, "panel.users.view");
  async function searchUsers() {
    setBusy(true);
    setError(false);
    try {
      const result = await apiClient<{ data: typeof results }>("/fa/v1/website/panel/users?q=" + encodeURIComponent(normalizeInput(query)), { requiresAuth: true });
      setResults(result.data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const destinations = [
    ["panel.orders.view", "شمارهٔ سفارش", PageUrls.WebsiteDashboard.Orders],
    ["designers.view", "نام یا موبایل طراح", PageUrls.WebsiteDashboard.Designers],
    ["access.admins.view", "نام یا موبایل همکار", PageUrls.WebsiteDashboard.Admins],
    ["catalog.products.view", "محصول", PageUrls.WebsiteDashboard.CatalogProducts],
    ["designers.designs.view", "طرح", PageUrls.WebsiteDashboard.CatalogDesigns],
  ].filter(([permission]) => hasPermission(permissions, permission));
  if (!destinations.length && !users) return null;
  return <>
    <IconButton aria-label="جست‌وجوی پنل" onClick={() => setOpen(true)}><SearchIcon /></IconButton>
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
      <DialogTitle>جست‌وجوی پنل</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField autoFocus label="عبارت جست‌وجو" value={query} disabled={busy} onChange={event => {
            setQuery(event.target.value);
            setResults(undefined);
            setError(false);
          }} />
          {users && <Button disabled={!query.trim()} loading={busy} onClick={searchUsers}>نام یا موبایل کاربر</Button>}
          {error && <Alert severity="error">جست‌وجو انجام نشد.</Alert>}
          {results?.length === 0 && <Typography>کاربری پیدا نشد.</Typography>}
          {results?.map(user => <Button key={user.id} href={`/grdl-pnl/users/?id=${user.id}`}>{user.first_name} {user.last_name} · {user.phone}</Button>)}
          {destinations.map(([permission, label, path]) => <Button key={permission} disabled={!query.trim()}
            onClick={() => {
              setOpen(false);
              router.push(path + "?q=" + encodeURIComponent(normalizeInput(query)));
            }}>{label}</Button>)}
        </Stack>
      </DialogContent>
    </Dialog>
  </>;
}
