import { CONTACT_MAP_CENTER } from "@/lib/contact-info";

export async function GET() {
  const key = process.env.NESHAN_API_KEY;
  if (!key) return new Response(null, { status: 404 });

  const params = new URLSearchParams({
    key,
    center: CONTACT_MAP_CENTER,
    type: "neshan",
    zoom: "16",
    width: "700",
    height: "400",
  });

  try {
    const map = await fetch(`https://api.neshan.org/v4/static?${params}`, {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 3600 },
    });
    const type = map.headers.get("content-type");
    if (map.ok && type?.startsWith("image/")) {
      return new Response(map.body, {
        headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600" },
      });
    }
  } catch {
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 502 });
}
