import { useState } from "react";
import { apiClient } from "@/lib/api-client";
import { Alert, Typography } from "@mui/material";
import { Button, Dialog, DialogContent, DialogTitle, IconButton, Stack, TextField } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { useRouter } from "@/lib/router";
import { PageUrls } from "@/lib/pages";
import { hasPermission } from "@/lib/permissions";
import { normalizeInput } from "@/lib/marketplace-format";
import { useTranslations } from "next-intl";

export default function PanelSearch({ permissions }: { permissions?: string[] }) {
  const panelText = useTranslations("panel.panelSearch");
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
    ["panel.orders.view", panelText("destinations"), PageUrls.WebsiteDashboard.Orders],
    ["designers.view", panelText("destinations2"), PageUrls.WebsiteDashboard.Designers],
    ["access.admins.view", panelText("destinations3"), PageUrls.WebsiteDashboard.Admins],
    ["catalog.products.view", panelText("destinations4"), PageUrls.WebsiteDashboard.CatalogProducts],
    ["designers.designs.view", panelText("destinations5"), PageUrls.WebsiteDashboard.CatalogDesigns],
  ].filter(([permission]) => hasPermission(permissions, permission));
  if (!destinations.length && !users) return null;
  return <>
    <IconButton aria-label={panelText("arialabel")} onClick={() => setOpen(true)}><SearchIcon /></IconButton>
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
      <DialogTitle>{panelText("arialabel")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField autoFocus label={panelText("label")} value={query} disabled={busy} onChange={event => {
            setQuery(event.target.value);
            setResults(undefined);
            setError(false);
          }} />
          {users && <Button disabled={!query.trim()} loading={busy} onClick={searchUsers}>{panelText("button")}</Button>}
          {error && <Alert severity="error">{panelText("alert")}</Alert>}
          {results?.length === 0 && <Typography>{panelText("typography")}</Typography>}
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
