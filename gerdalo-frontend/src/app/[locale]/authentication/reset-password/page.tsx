import * as React from "react";
import { getLocale } from "next-intl/server";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";
import type { Metadata } from "next";
import { getSEOMetadata } from "@/lib/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "reset-password");
}

export default function Page() {
  return (
    <>
      <ResetPasswordForm />
    </>
  );
}
