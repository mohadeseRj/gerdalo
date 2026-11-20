import { NextResponse } from "next/server";
import { PageUrls } from "@/lib/pages";
import { getSiteOrigin } from "@/lib/canonical-path";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
const DEFAULT_LOCALE = "fa";
export const dynamic = "force-dynamic";
const ROBOTS_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "public, max-age=60",
};

/** Paths that must never appear in robots.txt (Disallow would advertise them). */
const PRIVATE_PATH_MARKERS = [
  "authentication",
  "sign-in",
  "sign-up",
  "forgot-password",
  "reset-password",
  "confirm-email",
  "grdl-pnl",
  "/admin",
  "/secure",
  PageUrls.WebsiteDashboard.Base.replace(/\//g, "").trim(),
].filter(Boolean);

function fallbackRobots(): string {
  return ["User-agent: *", "Allow: /", `Sitemap: ${getSiteOrigin()}/sitemap.xml`, ""].join("\n");
}

function stripPrivatePathLines(robotsTxt: string): string {
  return robotsTxt
    .split(/\r?\n/)
    .filter((line) => {
      const lower = line.trim().toLowerCase();
      if (!lower) return true;
      if (!/^(disallow|allow|noindex)\s*:/i.test(lower)) return true;
      return !PRIVATE_PATH_MARKERS.some((marker) => lower.includes(marker.toLowerCase()));
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd()
    .concat("\n");
}

export async function GET() {
  try {
    const res = await fetch(`${API_URL}/${DEFAULT_LOCALE}/v1/seo/robots.txt`, {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 60 },
    });
    if (res.ok) {
      let text = stripPrivatePathLines(await res.text());
      if (!/sitemap:/i.test(text)) {
        text = `${text.trimEnd()}\nSitemap: ${getSiteOrigin()}/sitemap.xml\n`;
      }
      return new NextResponse(text, { headers: ROBOTS_HEADERS });
    }
  } catch {
    // fall through
  }

  return new NextResponse(fallbackRobots(), { headers: ROBOTS_HEADERS });
}
