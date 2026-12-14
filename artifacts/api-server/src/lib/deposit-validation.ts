export const MIN_DEPOSIT_AMOUNT = 300;
export const MAX_DEPOSIT_AMOUNT = 500_000;

export function isValidDepositAmount(amount: number): boolean {
  return Number.isInteger(amount)
    && amount >= MIN_DEPOSIT_AMOUNT
    && amount <= MAX_DEPOSIT_AMOUNT;
}
