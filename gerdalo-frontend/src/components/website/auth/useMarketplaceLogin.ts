"use client";

import { useRouter, usePathname } from "@/lib/router";
import { buildSignInUrl } from "@/lib/redirects";

export function useMarketplaceLogin() {
  const router = useRouter();
  const pathname = usePathname();

  return () => {
    const origin = pathname + window.location.search + window.location.hash;
    router.push(buildSignInUrl(origin));
  };
}
