import type { Customer, ExtractedOrderDraft, Product } from '../types/domain';

function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function findCustomerByPhone(customers: Customer[], phone: string): Customer | undefined {
  const digits = phoneDigits(phone);
  if (!digits) return undefined;
  return customers.find((customer) => phoneDigits(customer.phone) === digits);
}

export function isAvailableQuantity(quantity: number, stock: number): boolean {
  return Number.isSafeInteger(quantity) && quantity > 0 && Number.isFinite(stock) && quantity <= stock;
}

export interface RequestedLine {
  productId: string;
  variantId: string;
  quantity: number;
}

export function resolveOrderLines(products: Product[], requested: RequestedLine[]) {
  if (!requested.length) return null;
  const grouped = new Map<string, RequestedLine>();
  for (const line of requested) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) return null;
    const key = JSON.stringify([line.productId, line.variantId]);
    const previous = grouped.get(key);
    grouped.set(key, { ...line, quantity: (previous?.quantity ?? 0) + line.quantity });
  }
  const resolved: Array<{ product: Product; variant: Product['variants'][number]; quantity: number }> = [];
  for (const line of grouped.values()) {
    const product = products.find((p) => p.id === line.productId && p.isActive);
    const variant = product?.variants.find((v) => v.id === line.variantId);
    if (!product || !variant || !isAvailableQuantity(line.quantity, variant.stock)) return null;
    resolved.push({ product, variant, quantity: line.quantity });
  }
  return resolved;
}

function normalizeName(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

export function matchDraftLines(products: Product[], items: ExtractedOrderDraft['items']): RequestedLine[] | null {
  const lines: RequestedLine[] = [];
  for (const item of items) {
    const name = normalizeName(item.productName);
    if (!name) return null;
    const matches = products.filter((p) => p.isActive && (normalizeName(p.title) === name || normalizeName(p.sku) === name));
    if (matches.length !== 1) return null;
    const product = matches[0];
    const variants = item.variant?.trim()
      ? product.variants.filter((v) => normalizeName(v.label) === normalizeName(item.variant!) || normalizeName(v.sku) === normalizeName(item.variant!))
      : product.variants;
    if (variants.length !== 1) return null;
    lines.push({ productId: product.id, variantId: variants[0].id, quantity: item.quantity });
  }
  return resolveOrderLines(products, lines) ? lines : null;
}
