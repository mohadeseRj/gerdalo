'use client';

import { useLocale } from 'next-intl';
import { useMoney } from '@/components/website/cart/parts';
import { formatMarketplaceDate } from '@/lib/marketplace-format';

export function useOrderFormat() {
  const locale = useLocale();
  const tag = locale === 'fa' ? 'fa-IR' : 'en-US';
  const plain = new Intl.NumberFormat(tag, { useGrouping: false });
  const count = new Intl.NumberFormat(tag);
  return {
    locale,
    money: useMoney(),
    number: (value: number) => plain.format(value),
    count: (value: number) => count.format(value),
    date: (value: string, time = false) => formatMarketplaceDate(value, tag, time),
  };
}
