export type PaymentConfirmation = {
  kind: 'vip' | 'international_deposit';
  amount?: number;
  currency: string;
  expiresAt?: string | null;
  country?: string;
  operator?: string;
  createdAt: number;
};

const STORAGE_KEY = 'muzan_payment_confirmation';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function savePaymentConfirmation(
  confirmation: Omit<PaymentConfirmation, 'createdAt'>,
): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...confirmation,
      createdAt: Date.now(),
    }));
  } catch {
    // Navigation still works if browser session storage is unavailable.
  }
}

export function readPaymentConfirmation(): PaymentConfirmation | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PaymentConfirmation>;
    if (
      (value.kind !== 'vip' && value.kind !== 'international_deposit') ||
      (value.amount !== undefined && (
        typeof value.amount !== 'number' ||
        !Number.isFinite(value.amount) ||
        value.amount <= 0
      )) ||
      typeof value.currency !== 'string' ||
      typeof value.createdAt !== 'number' ||
      Date.now() - value.createdAt > MAX_AGE_MS
    ) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return value as PaymentConfirmation;
  } catch {
    return null;
  }
}

export function clearPaymentConfirmation(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
