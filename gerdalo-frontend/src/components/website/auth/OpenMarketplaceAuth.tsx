"use client";

import { useEffect } from "react";
import { useRouter } from "@/lib/router";
import { useSearchParams } from "next/navigation";
import { buildSignInUrl } from "@/lib/redirects";

export default function OpenMarketplaceAuth() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    router.replace(buildSignInUrl(searchParams.get("redirect") ?? undefined));
  }, [router, searchParams]);

  return null;
}
