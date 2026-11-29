/** Integer XOF points at 1%; exact decimal handling avoids floating-point over-credit. */
export function calculateCommissionPoints(amount: string): number {
  const [wholePart = "0", fractionPart = ""] = amount.split(".");
  const whole = wholePart.replace(/\D/g, "") || "0";
  const fraction = fractionPart.replace(/\D/g, "").padEnd(2, "0").slice(0, 2);
  const minorUnits = BigInt(whole) * 100n + BigInt(fraction || "0");
  return Number(minorUnits / 10_000n);
}

const pointRequestTransitions: Record<string, readonly string[]> = {
  pending: ["processing", "rejected"],
  processing: ["approved", "completed", "rejected"],
  approved: ["completed", "rejected"],
  completed: [],
  rejected: [],
};

export function canTransitionPointDepositRequest(from: string, to: string): boolean {
  return pointRequestTransitions[from]?.includes(to) ?? false;
}
