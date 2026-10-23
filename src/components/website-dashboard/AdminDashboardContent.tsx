"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";

export default function AdminDashboardContent() {
  const t = useTranslations("common.dashboard");

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 320,
        textAlign: "center",
        gap: 1,
        px: 2,
      }}
    >
      <Typography variant="h5" sx={{ fontWeight: 700 }}>
        {t("title")}
      </Typography>
      <Typography color="text.secondary">{t("placeholder")}</Typography>
    </Box>
  );
}
