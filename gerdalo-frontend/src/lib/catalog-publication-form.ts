import panelMessages from "../dictionaries/fa/panel.json" with { type: "json" };
export type PublicationStatus = 'draft' | 'published';

export type CatalogTranslation = {
  name?: string | null;
  title?: string | null;
  slug?: string | null;
  description?: string | null;
  print_description?: string | null;
  status?: PublicationStatus;
  published_at?: string | null;
};
export type Translations = Record<string, CatalogTranslation>;
export type Completeness = Record<string, string[]>;

export function editableTranslations(type: 'product' | 'category', locales: string[], translations: Translations = {}): Translations {
  return Object.fromEntries(locales.map(locale => {
    const row = translations[locale] ?? {};
    return [locale, {
      name: row.name ?? '', slug: row.slug ?? '', description: row.description ?? '',
      status: row.status ?? 'draft', published_at: row.published_at ?? null,
      ...(type === 'product' ? { title: row.title ?? '' } : { print_description: row.print_description ?? '' }),
    }];
  }));
}

export function localizedSlug(name: string): string {
  return name.trim().toLowerCase().replace(/[\s_]+/gu, '-').replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/-+/g, '-').replace(/^-|-$/g, '');
}

export function translationEdits(current: CatalogTranslation, patch: CatalogTranslation): CatalogTranslation {
  if (typeof patch.name === 'string' && (!current.slug || current.slug === localizedSlug(current.name ?? ''))) {
    return { ...current, ...patch, slug: localizedSlug(patch.name) };
  }
  return { ...current, ...patch };
}

export function copyPersian(source: CatalogTranslation, target: CatalogTranslation): CatalogTranslation {
  return {
    ...target,
    name: source.name,
    description: source.description,
    ...('title' in source && { title: source.title }),
    ...('print_description' in source && { print_description: source.print_description }),
  };
}

export function setPublication(translations: Translations, locales: string[], mode: 'all' | 'only' | 'unpublish', selected: string): Translations {
  return {
    ...translations,
    ...Object.fromEntries(locales.map(locale => {
      const current = translations[locale] ?? {};
      if (mode === 'unpublish' && locale !== selected) return [locale, current];
      const status = mode === 'all' || (mode === 'only' && locale === selected) ? 'published' : 'draft';
      return [locale, { ...current, status }];
    })),
  };
}

export function firstErrorLocale(errors: Record<string, unknown>, locales: string[]): string | undefined {
  return locales.find(locale => Object.keys(errors).some(field => field.startsWith('translations.' + locale + '.')));
}

export function missingFields(translation: CatalogTranslation, variantFields: string[] = []): string[] {
  return [
    ...(!translation.name?.trim() ? ['name'] : []),
    ...(!translation.slug?.trim() ? ['slug'] : []),
    ...variantFields.filter(field => field.startsWith('variants.')),
  ];
}

export function publicationErrors(translations: Translations, report: Completeness): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [locale, translation] of Object.entries(translations)) {
    if (translation.status !== 'published') continue;
    for (const field of missingFields(translation, report[locale])) {
      errors['translations.' + locale + '.' + field] = panelMessages.catalogValidation.requiredForPublication;
    }
  }
  return errors;
}

export function adminName(translations: Translations): string {
  return translations.fa?.name || translations.fa?.title
    || translations.en?.name || translations.en?.title
    || Object.values(translations).map(row => row.name || row.title).find(Boolean) || '';
}

export function publicationDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalized = value.replace(' ', 'T');
  const date = new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(normalized) ? normalized : normalized + 'Z');
  return Number.isNaN(date.valueOf()) ? null : date;
}

export function localDateInput(value: string | null | undefined): string {
  const date = publicationDate(value);
  if (!date) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function fromDateInput(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

export function isPublishedAt(translation: CatalogTranslation | undefined, time: number): boolean {
  return translation?.status === 'published' && (publicationDate(translation.published_at)?.getTime() ?? -Infinity) <= time;
}
