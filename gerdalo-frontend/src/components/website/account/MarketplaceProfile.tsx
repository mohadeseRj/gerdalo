"use client";

import { useEffect, useState } from "react";
import {
  Alert, Button, Stack, Typography,
} from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { useAuth } from "@/contexts/AuthContext";
import apiClient from "@/lib/api-client";
import { PageUrls } from "@/lib/pages";
import type { DesignerApplication, DesignerStatus } from "@/services/designerService";

type ApplicationState = {
  level: 1 | 2;
  status: DesignerStatus | null;
  reason: string | null;
  application: DesignerApplication | null;
  required_identity: string[];
};

export const identitySavedEvent = "marketplace-identity-saved";

export default function MarketplaceProfile() {
  const t = useTranslations("common.marketplaceProfile");
  const loginText = useTranslations("common.auth.modal");
  const seller = useTranslations("common.seller");
  const locale = useLocale();
  const { user, loading } = useAuth();
  const endpoint = `/${locale}/v1/account/seller-application`;
  const [state, setState] = useState<ApplicationState>();
  const [loadError, setLoadError] = useState(false);
  const [designerError, setDesignerError] = useState("");
  const [retry, setRetry] = useState(0);
  const userId = user?.id;

  useEffect(() => {
    if (loading || !userId) return;
    const abort = new AbortController();
    setLoadError(false);
    setState(undefined);
    apiClient<{ data: ApplicationState }>(endpoint, { requiresAuth: true, signal: abort.signal, disable401Redirect: true })
      .then(({ data }) => { if (!abort.signal.aborted) setState(data); })
      .catch(async () => {
        if (abort.signal.aborted) return;
        setLoadError(true);
        const messages = await apiClient<{ data: Record<string, string> }>(
          `/${locale}/v1/auth/otp/messages`, { signal: abort.signal },
        ).catch(() => undefined);
        if (!abort.signal.aborted) setDesignerError(messages?.data.designerError ?? "");
      });
    return () => abort.abort();
  }, [endpoint, userId, loading, retry, locale]);

  useEffect(() => {
    const reload = () => setRetry((count) => count + 1);
    window.addEventListener(identitySavedEvent, reload);
    return () => window.removeEventListener(identitySavedEvent, reload);
  }, []);


  return (
    <Stack component="section" spacing={2} sx={{ p: { xs: 2, md: 3 }, border: 1, borderColor: "divider", borderRadius: "var(--radius-md)" }}>
      {loadError ? (
        <Alert severity="error" action={<Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>
          {designerError || loginText("designerError")}
          <Button onClick={() => {
            if (document.referrer && new URL(document.referrer).origin === window.location.origin) history.back();
            else window.location.assign(PageUrls.Website.Home);
          }}>{loginText("back")}</Button>
        </Alert>
      ) : state ? (
        <>
          <Typography component="h2" variant="h6">{t(state.level === 2 ? "levelTwo" : "levelOne")}</Typography>
          <Typography>{t(state.level === 2 ? "levelTwoDescription" : "levelOneDescription")}</Typography>
          <Stack component="section" spacing={1} aria-labelledby="account-notifications">
            <Typography id="account-notifications" component="h2" variant="h6">{t("notifications")}</Typography>
            {state.status ? (
              <Alert severity={state.status === "rejected" || state.status === "disabled" ? "warning" : state.level === 2 ? "success" : "info"}>
                {t(state.status === "approved" && state.level === 1 ? "verifyEmail" : state.status)}
                {state.reason && <Typography sx={{ mt: 1, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{state.reason}</Typography>}
              </Alert>
            ) : <Typography>{t("noNotifications")}</Typography>}
          </Stack>
          {state.level === 2 && <Button component={Link} href={PageUrls.Website.Studio} variant="contained" sx={{ alignSelf: "start" }}>{t("studio")}</Button>}
          {(state.status === 'blocked' || state.status === 'disabled') && <Button component={Link} href="/contact/">{seller('help')}</Button>}
          {state.status === 'pending_review' && <Button component={Link} href="/designer-request/?form=1">{t('pending_review')}</Button>}
          {state.required_identity.length > 0 && <Button component={Link} href={PageUrls.Website.AccountProfile}>{t("personalInformation")}</Button>}
          {(state.status === null || state.status === "rejected") && state.required_identity.length > 0 && (
            <Alert severity="warning">{t("identityRequired", { fields: state.required_identity.map((field) => t(`fields.${field}`)).join("، ") })}</Alert>
          )}
          {(state.status === null || state.status === "rejected" || state.status === "needs_correction") && (
            <Button component={Link} href="/designer-request/?form=1" variant="contained" sx={{ alignSelf: "start" }}>
              {user?.seller_draft ? t('draft') : t(state.status === "rejected" || state.status === "needs_correction" ? "resubmit" : "apply")}
            </Button>
          )}
        </>
      ) : loading || user ? <Typography role="status">{t("loading")}</Typography> : (
        <Button component={Link} href="/login/?next=%2Faccount%2F" sx={{ alignSelf: "start" }}>{t("signIn")}</Button>
      )}
    </Stack>
  );
}
