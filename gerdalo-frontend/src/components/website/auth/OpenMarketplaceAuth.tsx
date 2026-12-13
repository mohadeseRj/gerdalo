"use client";

import { useEffect } from "react";
import { useRouter } from "@/lib/router";
import { useSearchParams } from "next/navigation";
import { useAuthModal, type AuthModalView } from "@/contexts/AuthModalContext";
import { PageUrls } from "@/lib/pages";

type OpenMarketplaceAuthProps = {
  view?: AuthModalView;
};

/** Opens the marketplace auth modal, then navigates home. */
export default function OpenMarketplaceAuth({
  view = "login",
}: OpenMarketplaceAuthProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { openAuthModal } = useAuthModal();

  useEffect(() => {
    const redirect = searchParams.get("redirect") ?? undefined;
    const requestedView = searchParams.get("view") === "register" ? "register" : view;
    openAuthModal({ view: requestedView, redirect });
    router.replace(PageUrls.Website.Home);
  }, [openAuthModal, router, searchParams, view]);

  return null;
}
