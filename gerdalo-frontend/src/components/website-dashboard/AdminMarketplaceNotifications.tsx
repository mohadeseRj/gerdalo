"use client";

import { Alert, Autocomplete, Button, FormControl, FormControlLabel, FormLabel, Paper, Radio, RadioGroup, Stack, TextField, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError, apiClient } from "@/lib/api-client";
import { hasPermission, SIDEBAR_PERMISSIONS } from "@/lib/permissions";
import NoticeManagement from "./NoticeManagement";

interface Recipient {
  id: number;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
}

function recipientLabel(recipient: Recipient) {
  const name = [recipient.first_name, recipient.last_name].filter(Boolean).join(" ");
  return [name, recipient.phone || recipient.email].filter(Boolean).join(" · ") || String(recipient.id);
}

const endpoint = "/v1/admin/notifications";
const messageLimit = 2000;

export default function AdminMarketplaceNotifications() {
  const t = useTranslations("common.adminMarketplaceNotifications");
  const { user, loading } = useAuth();
  const canSend = hasPermission(user?.permissions, SIDEBAR_PERMISSIONS.notifications);
  const [audience, setAudience] = useState<"all" | "selected">("selected");
  const [message, setMessage] = useState("");
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [options, setOptions] = useState<Recipient[]>([]);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<"invalidRecipients" | "sendError">();
  const [sentCount, setSentCount] = useState<number>();
  const request = useRef<{ fingerprint: string; id: string } | null>(null);

  useEffect(() => {
    if (audience !== "selected" || !canSend) return;
    const abort = new AbortController();
    setSearching(true);
    setSearchFailed(false);
    setOptions([]);
    const timer = setTimeout(async () => {
      try {
        const { data } = await apiClient<{ data: Recipient[] }>(
          `${endpoint}/recipients?q=${encodeURIComponent(query.trim().slice(0, 100))}`,
          { requiresAuth: true, signal: abort.signal, cache: "no-store" },
        );
        if (!abort.signal.aborted) setOptions(data);
      } catch {
        if (!abort.signal.aborted) setSearchFailed(true);
      } finally {
        if (!abort.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [audience, canSend, query]);

  const canSubmit = canSend && !saving && message.trim() && (audience === "all" || recipients.length > 0);

  async function sendNotice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError(undefined);
    setSentCount(undefined);
    const recipientIds = audience === "selected" ? recipients.map(({ id }) => id).sort((a, b) => a - b) : [];
    const fingerprint = JSON.stringify([audience, message.trim(), recipientIds]);
    try {
      if (request.current?.fingerprint !== fingerprint) {
        request.current = { fingerprint, id: crypto.randomUUID() };
      }
      const { data } = await apiClient<{ data: { sent_count: number } }>(endpoint, {
        method: "POST",
        requiresAuth: true,
        body: JSON.stringify({ request_id: request.current.id, audience, message: message.trim(), recipient_ids: recipientIds }),
      });
      request.current = null;
      setSentCount(data.sent_count);
      setMessage("");
      setAudience("selected");
      setRecipients([]);
      setQuery("");
    } catch (failure) {
      setError(failure instanceof ApiError && failure.errors?.recipient_ids ? "invalidRecipients" : "sendError");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 760 }}>
      <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
      {!loading && <NoticeManagement />}
      {loading ? <Typography role="status">{t("loading")}</Typography> : canSend && (
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack component="form" spacing={2.5} onSubmit={sendNotice}>
              {error && <Alert severity="error">{t(error)}</Alert>}
              {sentCount !== undefined && <Alert severity="success">{t("sent", { count: sentCount })}</Alert>}
              <FormControl disabled={saving}>
                <FormLabel id="notification-audience">{t("audience")}</FormLabel>
                <RadioGroup aria-labelledby="notification-audience" value={audience}
                  onChange={(_, value) => setAudience(value === "all" ? "all" : "selected")}>
                  <FormControlLabel control={<Radio />} value="selected" label={t("selected")} />
                  <FormControlLabel control={<Radio />} value="all" label={t("all")} />
                </RadioGroup>
              </FormControl>
              {audience === "selected" && (
                <Autocomplete multiple filterSelectedOptions filterOptions={(available) => available}
                  options={options} value={recipients} onChange={(_, value) => setRecipients(value)}
                  isOptionEqualToValue={(option, value) => option.id === value.id}
                  getOptionKey={(option) => option.id} getOptionLabel={recipientLabel}
                  inputValue={query} onInputChange={(_, value) => setQuery(value)}
                  loading={searching} disabled={saving} loadingText={t("loading")}
                  noOptionsText={t(searchFailed ? "searchError" : "noRecipients")}
                  renderInput={(params) => <TextField {...params} label={t("recipients")} placeholder={t("search")} />} />
              )}
              <TextField required multiline minRows={4} disabled={saving} label={t("message")}
                value={message} onChange={(event) => setMessage(event.target.value)}
                slotProps={{ htmlInput: { maxLength: messageLimit } }} />
              <Button variant="contained" type="submit" disabled={!canSubmit} sx={{ alignSelf: "flex-start" }}>
                {t(saving ? "sending" : "send")}
              </Button>
            </Stack>
          </Paper>
        )}
    </Stack>
  );
}
