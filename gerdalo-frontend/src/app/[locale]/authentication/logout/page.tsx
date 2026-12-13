import * as React from "react";
import LogoutContent from "@/components/auth/LogoutContent";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.app.metadata");
  return { title: t("logout") };
}

export default function Page() {
  return <LogoutContent />;
}
