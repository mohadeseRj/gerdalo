import { cache } from "react";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import { getLocale } from "next-intl/server";
import { getDesignerTerms } from "@/services/designerService";
import { earnings } from "@/services/earningsService";

/** A designer whose selling was stopped still reaches "income and withdrawal", and only that (F-364). */
export const studioAccess = cache(async (): Promise<"full" | "earnings" | "buyer"> => {
  try {
    await requireDesigner();
    return "full";
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      const stopped = await earnings.get(await getLocale()).then(data => data.access_stopped).catch(() => false);
      if (stopped) return "earnings";
      return "buyer";
    }
    throw error;
  }
});

// The terms endpoint checks the current selling permission on the server.
export const requireDesigner = cache(async () => {
  try {
    return await getDesignerTerms();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const prefix = await getLocale() === "en" ? "/en" : "";
      redirect(prefix + "/login/?next=/studio/");
    }
    throw error;
  }
});
