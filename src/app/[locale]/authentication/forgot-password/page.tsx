import * as React from "react";
import { Suspense } from "react";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { getSEOMetadata } from "@/lib/seo-metadata";
import OpenMarketplaceAuth from "@/components/website/auth/OpenMarketplaceAuth";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "forgot-password");
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <OpenMarketplaceAuth role="customer" view="forgot" />
    </Suspense>
  );
}
