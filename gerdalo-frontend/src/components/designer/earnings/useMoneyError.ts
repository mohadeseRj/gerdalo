import { useTranslations } from 'next-intl';
import { ApiError } from '@/lib/api-client';

const KNOWN = ['open', 'bank_change', 'no_bank', 'no_minimum', 'below_minimum', 'amount_changed', 'not_cancellable',
  'no_phone', 'code_wait', 'code_unavailable', 'code_expired', 'code_invalid'] as const;

/** The message of a refused money action, in the visitor's language. */
export function useMoneyError() {
  const t = useTranslations('studio.money.errors');

  return (error: unknown) => {
    if (error instanceof ApiError && error.status === 0) return t('offline');
    const code = error instanceof ApiError ? KNOWN.find(known => known === error.code) : undefined;

    return t(code ?? 'failed');
  };
}
