import * as React from "react";
import { getLocale } from "next-intl/server";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";
import type { Metadata } from "next";
import { getSEOMetadata } from "@/lib/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "forgot-password");
}

export default function Page() {
  return (
    <>
      <ForgotPasswordForm />
    </>
  );
}
