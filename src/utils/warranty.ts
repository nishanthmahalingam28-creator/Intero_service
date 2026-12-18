import type { Product } from '@/types';


export function getWarrantyEndDate(product: Product): Date | null {
  const warrantyPeriod = product.warranty_period ?? 0;

  if (!product.purchase_date || warrantyPeriod <= 0) {
    return null;
  }

  const base = new Date(product.purchase_date);
  const extra = product.warranty_extended_months ?? 0;
  const totalMonths = warrantyPeriod + extra;

  return addMonths(base, totalMonths);
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  const targetMonth = d.getMonth() + months;
  d.setMonth(targetMonth);
  return d;
}

export type WarrantyStatus = 'active' | 'expiring' | 'expired' | 'none';

export function getWarrantyStatus(product: Product, now: Date = new Date()): WarrantyStatus {
  const end = getWarrantyEndDate(product);
  if (!end) return 'none';
  const diffDays = Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
  if (diffDays < 0) return 'expired';
  if (diffDays <= 30) return 'expiring';
  return 'active';
}

export const WARRANTY_STATUS_LABEL: Record<WarrantyStatus, string> = {
  active: 'Under warranty',
  expiring: 'Expiring soon',
  expired: 'Out of warranty',
  none: 'No warranty',
};
