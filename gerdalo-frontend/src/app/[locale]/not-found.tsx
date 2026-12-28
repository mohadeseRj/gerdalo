"use client";

import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { Link } from "@/i18n/routing";
import Image from "next/image";
import { useTranslations } from "next-intl";

export default function NotFound() {
  const t = useTranslations("common.errors.notFound");
  const appT = useTranslations("common.app.images");

  return (
    <div data-ui="classic" style={{ display: "contents" }}>
      <Box
        sx={{
          py: { xs: "50px", md: "70px" },
        }}>
        <Box className="text-center mx-auto">
          <Box mb="20px">
            <Image src="/images/not-found.webp" alt={appT("notFound")} width={280} height={200} />
          </Box>

          <Typography
            variant="h4"
            sx={{
              fontSize: "21px",
              fontWeight: "700",
              mb: "13px",
              lineHeight: "1.4",
            }}>
            {t("title")}
          </Typography>

          <Typography sx={{ lineHight: "1.7", mb: "30px" }}>{t("description")}</Typography>

          <Link href={`/`}>
            <Button
              sx={{
                bgcolor: "primary.main",
                textTransform: "capitalize",
                borderRadius: "6px",
                fontWeight: "500",
                fontSize: "16px",
                padding: "12px 23px",
                color: "#fff !important",
                boxShadow: "none",
                display: "inline-block",
              }}>
              {t("buttonText")}
            </Button>
          </Link>
        </Box>
      </Box>
    </div>
  );
}
