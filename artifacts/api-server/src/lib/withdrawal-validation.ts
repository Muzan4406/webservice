export function isValidWithdrawalAmount(amount: number): boolean {
  return Number.isInteger(amount) && amount > 0;
}

export function normalizeTogoPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  const localNumber = digits.startsWith("228") && digits.length === 11
    ? digits.slice(3)
    : digits;
  return /^\d{8}$/.test(localNumber) ? localNumber : null;
}
