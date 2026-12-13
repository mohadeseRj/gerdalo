import { notFound, permanentRedirect, redirect } from "next/navigation";
import { defaultLocale } from "@/i18n/routing";
import { findSEORedirect, redirectStatus, toRedirectHref } from "@/lib/seo-redirects";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

async function loadRedirects() {
  try {
    const res = await fetch(`${API_URL}/${defaultLocale}/v1/seo/redirects`, {
      headers: { Accept: "application/json" },
      next: { revalidate: 60 },
    });
    if (!res.ok) return [];
    const json = await res.json();
    return json?.data?.redirects ?? [];
  } catch {
    return [];
  }
}

export default async function CatchAllPage({
  params,
}: {
  params: Promise<{ locale: string; rest?: string[] }>;
}) {
  const { rest } = await params;
  const requestPath = `/${(rest ?? []).join("/")}`;
  const match = findSEORedirect(requestPath, await loadRedirects());
  const destination = match ? toRedirectHref(match.new_url) : null;

  if (match && destination) {
    const status = redirectStatus(match.code);
    if (status === 307 || status === 302) {
      redirect(destination);
    }
    permanentRedirect(destination);
  }

  notFound();
}
