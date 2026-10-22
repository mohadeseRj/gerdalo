"use client";

import { useEffect } from "react";
import { useRouter } from "@/lib/router";
import { useSearchParams } from "next/navigation";
import { useAuthModal, type AuthModalRole, type AuthModalView } from "@/contexts/AuthModalContext";
import { PageUrls } from "@/lib/pages";

type OpenMarketplaceAuthProps = {
  role?: AuthModalRole;
  view?: AuthModalView;
};

/**
 * Soft-entry for legacy marketplace auth URLs: open the auth modal, then go home.
 * Admin continues to use the dedicated /authentication/sign-in page form.
 */
export default function OpenMarketplaceAuth({
  role = "customer",
  view = "login",
}: OpenMarketplaceAuthProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { openAuthModal } = useAuthModal();

  useEffect(() => {
    const redirect = searchParams.get("redirect") ?? undefined;
    openAuthModal({ role, view, redirect });
    router.replace(PageUrls.Website.Home);
  }, [openAuthModal, role, router, searchParams, view]);

  return null;
}
