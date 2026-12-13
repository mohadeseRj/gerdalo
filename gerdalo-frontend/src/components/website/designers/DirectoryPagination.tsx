"use client";

import { Pagination, PaginationItem } from "@mui/material";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { directoryQueryString, type DirectoryQuery } from "@/lib/designer-directory-query";

export default function DirectoryPagination({ query, pages }: { query: DirectoryQuery; pages: number }) {
  const t = useTranslations("common.products");
  const directory = useTranslations("common.designerDirectory");
  return (
    <Pagination count={pages} page={query.page} aria-label={directory("pagination")}
      getItemAriaLabel={(type, page) => type === "page" ? t("page", { page: page ?? 1 }) : t(type === "previous" ? "previous" : "next")}
      sx={{ mt: 4, "& ul": { justifyContent: "center" }, "& .MuiPaginationItem-root": { minWidth: 44, height: 44 } }}
      renderItem={item => item.page !== null && !item.disabled
        ? <PaginationItem {...item} component={Link} prefetch={false}
          href={PageUrls.Website.Designers + directoryQueryString({ ...query, page: item.page })} />
        : <PaginationItem {...item} />} />
  );
}
