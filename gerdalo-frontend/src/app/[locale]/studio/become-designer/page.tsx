import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import SellerApplication from "@/components/website/designers/SellerApplication";

export async function generateMetadata() {
  const t = await getTranslations("common.seller");
  return { title: t("form") };
}

export default function Page() {
  return <Suspense><SellerApplication /></Suspense>;
}
