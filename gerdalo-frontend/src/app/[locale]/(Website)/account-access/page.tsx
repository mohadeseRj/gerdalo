import { Suspense } from "react";
import OpenMarketplaceAuth from "@/components/website/auth/OpenMarketplaceAuth";

export const metadata = { robots: { index: false, follow: false } };

export default function AccountAccessPage() {
  return <Suspense><OpenMarketplaceAuth /></Suspense>;
}
