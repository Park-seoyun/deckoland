import { z } from 'zod';

export const pocketSchema = z.object({
  seeds: z.number().int().min(0).max(99),
  saplings: z.number().int().min(0).max(99),
  benches: z.number().int().min(0).max(99),
  mats: z.number().int().min(0).max(99),
});
export type Pocket = z.infer<typeof pocketSchema>;
export const starterPocket = (): Pocket => ({ seeds: 12, saplings: 6, benches: 3, mats: 3 });
const COST: Partial<Record<string, keyof Pocket>> = {
  sow: 'seeds',
  'plant-tree': 'saplings',
  'place-bench': 'benches',
  'place-mat': 'mats',
};
const RETURN: Partial<Record<string, keyof Pocket>> = {
  reap: 'seeds',
  'pull-tree': 'saplings',
  'lift-bench': 'benches',
  'lift-mat': 'mats',
};

export function canSpend(pocket: Pocket, op: string): boolean {
  const key = COST[op];
  return !key || pocket[key] > 0;
}

/** Apply to the actor only, and only after the cell edit has actually succeeded. */
export function settlePocket(pocket: Pocket, op: string): void {
  const spend = COST[op];
  const gain = RETURN[op];
  if (spend) pocket[spend] = Math.max(0, pocket[spend] - 1);
  if (gain) pocket[gain] = Math.min(99, pocket[gain] + (op === 'reap' ? 2 : 1));
}
