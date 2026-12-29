import { cache } from "react";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import { parseDirectoryQuery } from "@/lib/designer-directory-query";
import { getDesignerDirectory } from "@/services/designerDirectoryService";

/** One request per page view, shared by the count, the filters and the cards. */
export const loadDirectory = cache(async (locale: string, search: string) => {
  const query = parseDirectoryQuery(Object.fromEntries(new URLSearchParams(search)));
  return getDesignerDirectory(locale, query).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    return null;
  });
});
