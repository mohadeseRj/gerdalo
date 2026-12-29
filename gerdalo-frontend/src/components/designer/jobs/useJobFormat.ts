import { useLocale } from 'next-intl';

/** Dates and numbers of the studio's jobs in the visitor's language, on Tehran time. */
export function useJobFormat() {
  const locale = useLocale();
  const tag = locale === 'fa' ? 'fa-IR' : 'en-GB';
  return {
    locale,
    number: (value: number) => new Intl.NumberFormat(tag).format(value),
    date: (value: string) => new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(new Date(value)),
  };
}
