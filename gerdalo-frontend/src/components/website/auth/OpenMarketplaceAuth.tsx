"use client";

import { useEffect } from "react";
import { useRouter } from "@/lib/router";
import { useSearchParams } from "next/navigation";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { PageUrls } from "@/lib/pages";

/** Opens the marketplace sign-in modal, then navigates home. */
export default function OpenMarketplaceAuth() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { openAuthModal } = useAuthModal();

  useEffect(() => {
    const redirect = searchParams.get("redirect") ?? undefined;
    openAuthModal({ redirect });
    router.replace(PageUrls.Website.Home);
  }, [openAuthModal, router, searchParams]);

  return null;
}
