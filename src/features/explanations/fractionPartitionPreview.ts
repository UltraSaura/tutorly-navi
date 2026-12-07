import type { FractionTaskInput } from './unifiedFractionOperations';

export type FractionPartition = { n: number; d: number };
const gcd = (a: number, b: number): number => b === 0 ? a : gcd(b, a % b);

/** Bounded, exact visual transformations. Never grade or advance a checkpoint. */
export function fractionPartitionPreview(input: FractionTaskInput): FractionPartition[] | null {
  const v = input.values;
  const valid = (n: number, d: number) => Number.isSafeInteger(n) && Number.isSafeInteger(d) && n >= 0 && n <= d && d > 0 && d <= 48;
  if (!valid(v[0], v[1])) return null;
  let parts: FractionPartition[];
  switch (input.operation) {
    case 'comparison': case 'subtraction': {
      if (!valid(v[2], v[3])) return null;
      const d = v[1] / gcd(v[1], v[3]) * v[3];
      if (v[1] === v[3] || d > 48) return null;
      parts = [{ n: v[0] * (d / v[1]), d }, { n: v[2] * (d / v[3]), d }];
      break;
    }
    case 'equivalent':
      if (!Number.isSafeInteger(v[2]) || v[2] <= v[1] || v[2] > 48 || v[2] % v[1]) return null;
      parts = [{ n: v[0] * (v[2] / v[1]), d: v[2] }];
      break;
    case 'simplification': {
      // Show one legal regrouping, not necessarily the complete simplification.
      const common = gcd(v[0], v[1]);
      if (common <= 1) return null;
      let factor = 2;
      while (common % factor) factor++;
      parts = [{ n: v[0] / factor, d: v[1] / factor }];
      break;
    }
    default: return null;
  }
  return parts.every(p => valid(p.n, p.d)) ? parts : null;
}
