export const directorySorts = ["newest", "popular", "alphabetical"] as const;
export const directorySearchLimit = 100;
export type DirectorySort = typeof directorySorts[number];
export type DirectoryQuery = { q: string; sort: DirectorySort; page: number };

export function parseDirectoryQuery(input: Record<string, string | string[] | undefined>): DirectoryQuery {
  const { q, sort, page } = input;
  const number = typeof page === "string" && /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1;
  return {
    q: typeof q === "string" ? Array.from(q.trim()).slice(0, directorySearchLimit).join("") : "",
    sort: directorySorts.find(option => option === sort) ?? "newest",
    page: number <= 10_000 ? number : 1,
  };
}

export function directoryQueryString({ q, sort, page }: DirectoryQuery): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (sort !== "newest") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));

  return params.size ? `?${params}` : "";
}
