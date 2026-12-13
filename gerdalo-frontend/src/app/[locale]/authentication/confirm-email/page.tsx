import * as React from "react";
import { getLocale } from "next-intl/server";
import ConfirmEmailForm from "@/components/auth/ConfirmEmailForm";
import type { Metadata } from "next";
import { getSEOMetadata } from "@/lib/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "confirm-email");
}

export default function Page() {
  return (
    <>
      <ConfirmEmailForm />
    </>
  );
}
