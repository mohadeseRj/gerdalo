import { cache } from "react";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import { getLocale } from "next-intl/server";
import { getDesignerTerms } from "@/services/designerService";

// The terms endpoint checks the current selling permission on the server.
export const requireDesigner = cache(async () => {
  try {
    return await getDesignerTerms();
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status)) {
      const prefix = await getLocale() === "en" ? "/en" : "";
      redirect(prefix + (error.status === 403 ? "/designer-request/" : "/login/?next=/studio/"));
    }
    throw error;
  }
});
