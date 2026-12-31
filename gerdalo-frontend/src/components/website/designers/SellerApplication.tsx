"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Skeleton, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link } from "@/i18n/routing";
import { safeLoginPath } from "@/lib/login-path";
import { sellerGuide, type Guide } from "@/services/sellerService";
import MenuBookOutlined from "@mui/icons-material/MenuBookOutlined";
import styles from "./Application.module.css";
import SellerForm from "./SellerForm";

export default function SellerApplication() {
  const locale = useLocale();
  const t = useTranslations("common.seller");
  const requested = useSearchParams().get("next");
  const origin = requested && safeLoginPath(requested) ? requested : "";
  const [guide, setGuide] = useState<Guide>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError(false);
    sellerGuide(locale).then(data => { if (active) setGuide(data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [locale, retry]);

  return <section id="form" className={styles.application}>
    <header className={styles.pageHeader}>
      <Typography component="h1" variant="h4">{t("form")}</Typography>
      <Button component={Link} href="/designer-guide/" variant="outlined" startIcon={<MenuBookOutlined />}>{t("guide")}</Button>
    </header>
    {error ? <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>{t("retry")}</Button>}>
      {t(navigator.onLine ? "error" : "offline")}
    </Alert> : guide ? <SellerForm guide={guide} origin={origin} /> : <Skeleton height={350} />}
  </section>;
}
