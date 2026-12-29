'use client';

import Pager from '@/components/website/designers/Pager';

/** The shared pager needs a function, which a server page cannot hand over; this builds it from the address. */
export default function CollectionPager({ path, query, page, pages, label }: {
  path: string; query: string; page: number; pages: number; label: string;
}) {
  return <Pager label={label} page={page} pages={pages} href={number => {
    const next = new URLSearchParams(query);
    if (number > 1) next.set('page', String(number));
    else next.delete('page');
    return path + (next.size ? `?${next}` : '');
  }} />;
}
