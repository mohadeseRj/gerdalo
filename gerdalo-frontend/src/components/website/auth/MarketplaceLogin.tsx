"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Checkbox, CircularProgress, FormControlLabel, Stack, TextField, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "@/i18n/routing";
import apiClient, { ApiError } from "@/lib/api-client";
import { isAllowedLoginRedirect, STUDIO_BASE, withLocalePrefix } from "@/lib/redirects";
import { normalizeDigits } from "@/lib/marketplace-format";
import authService from "@/services/auth.service";

type Challenge = { phone: string; id: string; length: number; until: number; designer: boolean; local: boolean; demoCode?: string };
const storageKey = "marketplace-login";
const editedKey = "marketplace-login-edit";

function mobileNumber(value: string) {
  const number = normalizeDigits(value).replace(/[\s-]/g, "");
  return /^(?:\+98|0098|98|0)?9[0-9]{9}$/.test(number) ? "0" + number.slice(-10) : "";
}

export default function MarketplaceLogin() {
  const locale = useLocale();
  const t = useTranslations("common.auth.modal");
  const params = useSearchParams();
  const navigating = useRef(false);
  const { user, loading, login } = useAuth();
  const next = params.get("next");
  const origin = isAllowedLoginRedirect(next, false) ? next.replace(/^\/(?:fa|en)(?=\/)/, "") : "/";
  const [phone, setPhone] = useState("");
  const [designer, setDesigner] = useState(params.get("designer") === "1");
  const [challenge, setChallenge] = useState<Challenge>();
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const [messages, setMessages] = useState<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const previous = useRef<Challenge | undefined>(undefined);
  const mobile = mobileNumber(phone);
  const remaining = Math.max(0, Math.ceil((until - now) / 1000));
  const endpoint = `/${locale}/v1/auth/otp/`;
  const counting = remaining > 0;

  useEffect(() => {
    apiClient<{ data: Record<string, string> }>(endpoint + "messages")
      .then(result => setMessages(result.data)).catch(() => setMessages({}));
    const saved = sessionStorage.getItem(storageKey) ?? sessionStorage.getItem(editedKey);
    if (saved) {
      try {
        const step: Challenge = JSON.parse(saved);
        if (sessionStorage.getItem(storageKey)) setChallenge(step);
        else previous.current = step;
        setPhone(step.phone);
        setDesigner(step.designer);
        if (sessionStorage.getItem(storageKey)) setUntil(step.until);
      } catch {
        sessionStorage.removeItem(storageKey);
        sessionStorage.removeItem(editedKey);
      }
    }
    setNow(Date.now());
    setReady(true);
  }, [endpoint]);

  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [counting]);

  useEffect(() => {
    if (!ready || loading || navigating.current || !user) return;
    navigating.current = true;
    sessionStorage.removeItem(storageKey);
    sessionStorage.removeItem(editedKey);
    const target = designer ? user.can_sell ? STUDIO_BASE : "/studio/become-designer/" : origin;
    window.location.replace(withLocalePrefix(target, locale));
  }, [loading, user, ready, designer, origin, locale]);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === "auth_token" && event.newValue) window.location.reload();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function edit() {
    previous.current = challenge;
    if (challenge) sessionStorage.setItem(editedKey, JSON.stringify(challenge));
    setChallenge(undefined);
    setOtp("");
    setError("");
    setUntil(challenge?.until ?? 0);
    sessionStorage.removeItem(storageKey);
  }

  useEffect(() => {
    if (!challenge) return;
    if (!history.state?.otpStep) history.pushState({ ...history.state, otpStep: true }, "");
    const back = () => edit();
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [challenge]);

  async function submit(action: "send" | "verify", code = otp) {
    if (pending.current) return;
    if (!mobile) {
      setError("invalidPhone");
      return;
    }
    if (action === "verify" && (!challenge || code.length !== challenge.length)) return;
    if (action === "send" && remaining > 0) return;
    pending.current = true;
    setBusy(true);
    setError("");
    let retryAfter = 0;
    try {
      if (action === "verify" && challenge) {
        navigating.current = true;
        await login({ phone: mobile, otp: code, challenge: challenge.id }, { redirect: origin, designer });
        sessionStorage.removeItem(storageKey);
        return;
      }
      if (previous.current && previous.current.phone !== mobile) {
        await apiClient(endpoint + "cancel", {
          method: "POST",
          body: JSON.stringify({ phone: previous.current.phone, challenge: previous.current.id }),
        });
        previous.current = undefined;
        sessionStorage.removeItem(editedKey);
      }
      await authService.requestLoginCode(mobile, locale, headers => {
        retryAfter = Number(headers.get("Retry-After"));
        const id = headers.get("X-Otp-Challenge");
        if (!id) return;
        const step = {
          phone: mobile, id, designer, length: Number(headers.get("X-Otp-Length")),
          until: Date.now() + retryAfter * 1000, local: headers.get("X-Otp-Local") === "1",
          demoCode: headers.get("X-Otp-Demo-Code") ?? undefined,
        };
        sessionStorage.removeItem(editedKey);
        sessionStorage.setItem(storageKey, JSON.stringify(step));
        setChallenge(step);
        setUntil(step.until);
        setNow(Date.now());
        setOtp("");
      });
    } catch (failure) {
      navigating.current = false;
      const problem = failure instanceof ApiError ? failure : undefined;
      if (authService.isAuthenticated()) {
        window.location.reload();
        return;
      }
      if (problem?.status === 429) {
        setError("tooManyAttempts");
        if (retryAfter) {
          setNow(Date.now());
          setUntil(Date.now() + retryAfter * 1000);
        }
      } else if (problem?.code === "OTP_ACCOUNT_UNAVAILABLE") setError("blocked");
      else if (problem?.code === "OTP_EXPIRED") setError("expired");
      else if (problem?.code === "OTP_INVALID") {
        setError("invalidCode");
        setOtp("");
      } else if (problem?.code === "OTP_UNAVAILABLE") setError("sendFailed");
      else if (problem?.status === 422 && action === "send") setError("invalidPhone");
      else setError("network");
    } finally {
      pending.current = false;
      setBusy(false);
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  if (!ready || loading || user) return <Stack alignItems="center" py={8} sx={{ "@media (scripting: none)": { display: "none" } }}><CircularProgress /></Stack>;

  const masked = "\u2066" + mobile.slice(0, 4) + "••••" + mobile.slice(-3) + "\u2069";
  const verify = !!challenge;
  const message = error && (messages[error] || t(error));
  return (
    <Stack component="form" spacing={2} onSubmit={event => {
      event.preventDefault();
      void submit(verify ? "verify" : "send");
    }} sx={{
      width: "100%", maxWidth: 440, mx: "auto", my: { xs: 2, sm: 6 }, p: { xs: 2, sm: 4 },
      bgcolor: "var(--paper-0)", borderRadius: "var(--radius-lg)", boxShadow: { sm: "var(--shadow-card)" },
    }}>
      <Typography variant="h5" component="h1" fontWeight={800}>{t("loginTitle")}</Typography>
      <Typography>{verify ? t(challenge.local ? "localCode" : "codeSent", { phone: masked }) : t("intro")}</Typography>
      {challenge?.demoCode && <Alert severity="info">{t("demoCode", { code: challenge.demoCode })}</Alert>}
      <TextField key={verify ? "otp" : "phone"} inputRef={input} autoFocus fullWidth
        name={verify ? "otp" : "phone"} type={verify ? "text" : "tel"}
        label={t(verify ? "codeLabel" : "phoneLabel")} placeholder={verify ? "" : "09123456789"}
        autoComplete={verify ? "one-time-code" : "tel"} disabled={busy}
        slotProps={{ htmlInput: { dir: "ltr", inputMode: "numeric" } }}
        value={verify ? otp : phone} onBlur={() => { if (!verify && !mobile) setError("invalidPhone"); }}
        error={error === "invalidPhone" || error === "invalidCode"}
        helperText={error === "invalidPhone" || error === "invalidCode" ? message : undefined}
        onChange={event => {
          const value = normalizeDigits(event.target.value);
          setError("");
          if (!challenge) {
            setPhone(value);
            if (previous.current?.phone === mobileNumber(value)) setUntil(previous.current.until);
            else setUntil(0);
            return;
          }
          const code = value.replace(/\D/g, "").slice(0, challenge.length);
          setOtp(code);
          if (code.length === challenge.length) void submit("verify", code);
        }} />
      {!verify && <FormControlLabel label={t("designer")} control={
        <Checkbox checked={designer} disabled={busy} onChange={event => setDesigner(event.target.checked)} />
      } />}
      {message && error !== "invalidPhone" && error !== "invalidCode" && <Alert severity="error">{message}</Alert>}
      <Button type="submit" variant="contained" loading={busy} sx={{ minHeight: 48 }}
        disabled={verify ? otp.length !== challenge.length : !mobile || counting}>
        {t(error === "network" ? "retry" : verify ? "verifyCode" : "sendOtp")}
      </Button>
      {error === "blocked" && <Button component={Link} href="/contact/" sx={{ minHeight: 44 }}>{t("contact")}</Button>}
      <Stack direction="row" justifyContent="space-between" flexWrap="wrap">
        {verify ? <>
          <Button disabled={busy} sx={{ minHeight: 44 }} onClick={() => history.back()}>{t("editPhone")}</Button>
          <Button disabled={busy || remaining > 0} sx={{ minHeight: 44 }} onClick={() => void submit("send")}>
            {t("resendCode")} {remaining > 0 && remaining.toLocaleString(locale)}
          </Button>
        </> : <>
          <Button component={Link} href={origin} sx={{ minHeight: 44 }}>{t("back")}</Button>
          {remaining > 0 && <Typography>{remaining.toLocaleString(locale)}</Typography>}
        </>}
      </Stack>
    </Stack>
  );
}
