import type { Customer } from '../types/domain';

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
