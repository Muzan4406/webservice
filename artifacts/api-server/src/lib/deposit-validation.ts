export const MIN_DEPOSIT_AMOUNT = 500;
export const MAX_DEPOSIT_AMOUNT = 500_000;

export function isValidDepositAmount(amount: number): boolean {
  return Number.isInteger(amount)
    && amount >= MIN_DEPOSIT_AMOUNT
    && amount <= MAX_DEPOSIT_AMOUNT;
}

export type DepositNetwork = "tmoney" | "moov_money";

export interface DepositNetworkConfig {
  tmoneyEnabled?: boolean | null;
  moovMoneyEnabled?: boolean | null;
  moovMoneyNumber?: string | null;
  moovMoneyUssdCode?: string | null;
}

export function isDepositNetworkConfigured(
  operator: DepositNetwork,
  config: DepositNetworkConfig | null | undefined,
): boolean {
  if (operator === "tmoney") return config?.tmoneyEnabled ?? true;
  return Boolean(
    config?.moovMoneyEnabled
    && (config.moovMoneyNumber?.trim() || config.moovMoneyUssdCode?.trim()),
  );
}
