"use client";

import { Button } from "@mui/material";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { DESIGNER_SIGN_IN_PATH } from "@/lib/redirects";
import authService from "@/services/auth.service";

export default function DesignerLogout() {
  const t = useTranslations("designer");
  const [busy, setBusy] = useState(false);
  return <Button loading={busy} onClick={async () => {
    setBusy(true);
    await authService.logout("fa");
    window.location.assign(DESIGNER_SIGN_IN_PATH + "/");
  }}>{t("logout")}</Button>;
}
