import SellerPage from "@/components/website/designers/SellerPage";
import { Suspense } from "react";

export const metadata = { robots: { index: false, follow: false } };

export default function DesignerRequest() {
  return <Suspense><SellerPage /></Suspense>;
}
