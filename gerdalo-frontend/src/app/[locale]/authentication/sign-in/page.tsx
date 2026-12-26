import * as React from "react";
import { getLocale } from "next-intl/server";
import SignInForm from "@/components/auth/SignInForm";
import type { Metadata } from "next";
import { getSEOMetadata } from "@/lib/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { ...await getSEOMetadata(locale, "sign-in"), robots: { index: false, follow: false } };
}

export default function Page() {
  return (
    <>
      <SignInForm />
    </>
  );
}
