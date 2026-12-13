import 'server-only';
import { locales } from '@/i18n/routing';

export async function fetchActivePublicLocales(): Promise<string[]> {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  try {
    const response = await fetch(base.replace(/\/$/, '') + '/v1/languages', {
      cache: 'no-store', signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return [];
    const languages: { code: string; is_active: boolean }[] = await response.json();
    return languages.filter(language => language.is_active && locales.includes(language.code)).map(language => language.code);
  } catch {
    return [];
  }
}
