import { Suspense } from "react";
import MarketplaceLogin from "@/components/website/auth/MarketplaceLogin";

export const metadata = { robots: { index: false, follow: false } };

export default function LoginPage() {
  return <Suspense><MarketplaceLogin /></Suspense>;
}
