export const directorySorts = ["newest", "popular", "alphabetical"] as const;
export const directorySearchLimit = 100;
export const designerSpecialties = ["typography", "illustration", "logo", "character", "pattern", "calligraphy", "other"] as const;
export type DirectorySort = typeof directorySorts[number];
export type DirectoryQuery = { q: string; sort: DirectorySort; specialty: string[]; page: number };
type Input = Record<string, string | string[] | undefined>;

export function parsePage(page: string | string[] | undefined): number {
  const number = typeof page === "string" && /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1;
  return number <= 10_000 ? number : 1;
}

export function parseDirectoryQuery(input: Input): DirectoryQuery {
  const { q, sort, specialty, page } = input;
  const chosen = typeof specialty === "string" ? specialty.split(",") : [];
  return {
    q: typeof q === "string" ? Array.from(q.trim()).slice(0, directorySearchLimit).join("") : "",
    sort: directorySorts.find(option => option === sort) ?? "newest",
    specialty: designerSpecialties.filter(option => chosen.includes(option)),
    page: parsePage(page),
  };
}

export function directoryQueryString({ q, sort, specialty, page }: DirectoryQuery): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (specialty.length) params.set("specialty", specialty.join(","));
  if (sort !== "newest") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));

  return params.size ? `?${params}` : "";
}

export const designerTabs = ["products", "designs", "collections"] as const;
export const workSorts = ["newest", "bestseller", "price_asc", "price_desc"] as const;
export type DesignerTab = typeof designerTabs[number];
export type WorkSort = typeof workSorts[number];
export type DesignerQuery = { tab?: DesignerTab; sort: WorkSort; category: string; tag: string; page: number };

/** The choices of a designer page, as they stay in its address. */
export function parseDesignerQuery(input: Input): DesignerQuery {
  const { tab, sort, category, tag, page } = input;
  return {
    tab: designerTabs.find(option => option === tab),
    sort: workSorts.find(option => option === sort) ?? "newest",
    category: typeof category === "string" ? category.slice(0, 200) : "",
    tag: typeof tag === "string" ? Array.from(tag.trim()).slice(0, 60).join("") : "",
    page: parsePage(page),
  };
}

export function designerQueryString({ tab, sort, category, tag, page }: DesignerQuery): string {
  const params = new URLSearchParams();
  if (tag) params.set("tag", tag);
  if (tab) params.set("tab", tab);
  if (sort !== "newest") params.set("sort", sort);
  if (category) params.set("category", category);
  if (page > 1) params.set("page", String(page));

  return params.size ? `?${params}` : "";
}

/** The first tab with something in it, unless the address asks for another filled one (F-438). */
export function openTab(asked: DesignerTab | undefined, counts: Record<DesignerTab, number>): DesignerTab | undefined {
  return asked && counts[asked] > 0 ? asked : designerTabs.find(tab => counts[tab] > 0);
}
