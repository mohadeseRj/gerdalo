"use client";

import { Button } from "@mui/material";
import { useTranslations } from "next-intl";
import { useState } from "react";
import MobileAccountDialog from "./MobileAccountDialog";

export default function AccountBack() {
  const t = useTranslations("common.marketplaceProfile");
  const [open, setOpen] = useState(false);
  return <>
    <Button sx={{ display: { lg: "none" }, minHeight: 44 }} onClick={() => setOpen(true)}>{t("back")}</Button>
    <MobileAccountDialog open={open} onClose={() => setOpen(false)} />
  </>;
}
