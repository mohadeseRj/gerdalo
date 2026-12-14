"use client";

import CloseIcon from "@mui/icons-material/Close";
import { Dialog, DialogContent, DialogTitle, IconButton } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import AccountNavigation from "./AccountNavigation";

export default function MobileAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("common.website.header");
  const { direction } = useTheme();

  return (
    <Dialog fullScreen open={open} onClose={onClose} aria-labelledby="mobile-account-title"
      slotProps={{ paper: { dir: direction } }}>
      <DialogTitle id="mobile-account-title" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {t("myAccount")}
        <IconButton onClick={onClose} aria-label={t("closeMenu")}><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent sx={{ p: 0 }}>
        <AccountNavigation fullWidth onSelect={onClose} />
      </DialogContent>
    </Dialog>
  );
}
