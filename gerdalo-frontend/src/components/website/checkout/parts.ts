export const card = {
  border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', bgcolor: 'var(--paper-0)',
  p: { xs: 2, md: 2.5 }, boxShadow: 'none',
};

export const choice = (selected: boolean) => ({
  border: '1px solid', borderColor: selected ? 'var(--ink-900)' : 'var(--line)', borderRadius: 'var(--radius-md)',
  bgcolor: selected ? 'var(--paper-100)' : 'transparent',
});

/** A delivery day such as "12 Dey"; the server sends Tehran dates. */
export const day = (value: string, locale: string, weekday = false) => new Intl.DateTimeFormat(locale, {
  timeZone: 'Asia/Tehran', calendar: locale === 'fa' ? 'persian' : 'gregory',
  day: 'numeric', month: 'long', ...(weekday && { weekday: 'long' }),
}).format(new Date(value));

export const hour = (value: string, locale: string) =>
  locale === 'fa' ? value.replace(/[0-9]/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]) : value;
