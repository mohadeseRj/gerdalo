import { cache } from "react";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import { ACCOUNT_BASE } from "@/lib/redirects";
import { getDesignerTerms } from "@/services/designerService";

// The terms endpoint checks the current selling permission on the server.
export const requireDesigner = cache(async () => {
  try {
    return await getDesignerTerms();
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status)) redirect(ACCOUNT_BASE);
    throw error;
  }
});
