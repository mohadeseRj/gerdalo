import { cache } from "react";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import { DESIGNER_SIGN_IN_PATH } from "@/lib/redirects";
import { getDesignerTerms } from "@/services/designerService";

// The proxy routes by account type. The terms endpoint verifies the current
// designer account and supplies acceptance status for the existing workflows.
export const requireDesigner = cache(async () => {
  try {
    return await getDesignerTerms();
  } catch (error) {
    if (error instanceof ApiError && [401, 403].includes(error.status)) redirect(DESIGNER_SIGN_IN_PATH + "/");
    throw error;
  }
});
