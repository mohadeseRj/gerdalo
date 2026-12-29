"use client";

import { Box, Button, Pagination, PaginationItem, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";

/** Numbered pages; on a phone the current number sits between previous and next (F-114). */
export default function Pager({ page, pages, href, label }: {
  page: number; pages: number; href: (page: number) => string; label: string;
}) {
  const t = useTranslations("common.products");
  const locale = useLocale();
  if (pages <= 1) return null;
  const number = (value: number) => value.toLocaleString(locale === "fa" ? "fa-IR" : "en-US");
  return (
    <Box component="nav" aria-label={label} sx={{ mt: 4 }}>
      <Stack direction="row" alignItems="center" justifyContent="center" gap={2} sx={{ display: { xs: "flex", sm: "none" } }}>
        {page > 1 ? <Button component={Link} href={href(page - 1)} variant="outlined">{t("previous")}</Button>
          : <Button variant="outlined" disabled>{t("previous")}</Button>}
        <Typography aria-current="page">{number(page)} / {number(pages)}</Typography>
        {page < pages ? <Button component={Link} href={href(page + 1)} variant="outlined">{t("next")}</Button>
          : <Button variant="outlined" disabled>{t("next")}</Button>}
      </Stack>
      <Pagination count={pages} page={page}
        getItemAriaLabel={(type, value) => type === "page" ? t("page", { page: value ?? 1 }) : t(type === "previous" ? "previous" : "next")}
        sx={{ display: { xs: "none", sm: "block" }, "& ul": { justifyContent: "center" }, "& .MuiPaginationItem-root": { minWidth: 44, height: 44 } }}
        renderItem={item => item.page !== null && !item.disabled
          ? <PaginationItem {...item} page={number(item.page)} component={Link} prefetch={false} href={href(item.page)} />
          : <PaginationItem {...item} page={item.page === null ? null : number(item.page)} />} />
    </Box>
  );
}
