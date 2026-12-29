"use client";

import { useTranslations } from "next-intl";
import { PageUrls } from "@/lib/pages";
import { directoryQueryString, type DirectoryQuery } from "@/lib/designer-directory-query";
import Pager from "./Pager";

export default function DirectoryPagination({ query, pages }: { query: DirectoryQuery; pages: number }) {
  const t = useTranslations("common.designerDirectory");
  return <Pager page={query.page} pages={pages} label={t("pagination")}
    href={page => PageUrls.Website.Designers + directoryQueryString({ ...query, page })} />;
}
