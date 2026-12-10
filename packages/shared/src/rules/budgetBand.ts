import type { BudgetBand } from "../contracts/enums.js";

export interface BudgetBandInput {
  totalBudgets: number;
  totalBaseValue: number;
  totalSlots: number;
  healthyMin?: number;
  healthyMax?: number;
}

export interface BudgetBandResult {
  ratio: number;
  avgBudgetPerSlot: number;
  avgBasePerSlot: number;
  band: BudgetBand;
}

export function computeBudgetBand(input: BudgetBandInput): BudgetBandResult {
  const healthyMin = input.healthyMin ?? 1.3;
  const healthyMax = input.healthyMax ?? 1.8;

  const avgBudgetPerSlot =
    input.totalSlots > 0 ? Math.round(input.totalBudgets / input.totalSlots) : 0;
  const avgBasePerSlot =
    input.totalSlots > 0 ? Math.round(input.totalBaseValue / input.totalSlots) : 0;

  const ratio =
    input.totalBaseValue > 0 ? Number((input.totalBudgets / input.totalBaseValue).toFixed(2)) : 0;

  let band: BudgetBand = "HEALTHY";
  if (ratio < healthyMin) {
    band = "TOO_LOW";
  } else if (ratio > healthyMax) {
    band = "TOO_HIGH";
  }

  return { ratio, avgBudgetPerSlot, avgBasePerSlot, band };
}
