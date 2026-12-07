import { parseExactNumber, rational, formatExactDecimal, type UnifiedNumberTask, type ExactRational } from './unifiedNumberEngine';

export type RatioGuide = { divisor: string; quantity: string; expected: string; question: string; hint: string; next: string };
/** A voluntary prerequisite checkpoint, derived from the exact numeric engine. */
export function buildRatioGuide(task: UnifiedNumberTask): RatioGuide | null {
  try {
    const percent = ['percentage-of', 'percentage-increase', 'percentage-decrease'].includes(task.kind);
    if (!percent && task.kind !== 'proportion-missing') return null;
    const divisor = percent ? '100' : task.values[0];
    const quantity = task.values[1];
    const a = parseExactNumber(divisor), b = parseExactNumber(quantity);
    if (a.numerator <= 0n || b.numerator < 0n) return null;
    const expected = formatExactDecimal(rational(b.numerator * a.denominator, b.denominator * a.numerator));
    return { divisor, quantity, expected,
      question: percent ? `Combien vaut 1 % de ${quantity} ?` : `Si ${divisor} unités correspondent à ${quantity}, quelle est la valeur pour une unité ?`,
      hint: `Divise ${quantity} par ${divisor} : tu cherches une seule part.`,
      next: percent ? `Multiplie maintenant cette valeur par ${task.values[0]} pour trouver le montant du pourcentage.` : `Multiplie maintenant cette valeur par ${task.values[2]} pour trouver la quantité cherchée.` };
  } catch { return null; }
}

function exactAnswer(raw: string): ExactRational {
  const match = raw.trim().match(/^([+-]?\d+)\s*\/\s*(\d+)$/);
  return match ? rational(BigInt(match[1]), BigInt(match[2])) : parseExactNumber(raw);
}
export function gradeRatioGuideAnswer(raw: string, guide: RatioGuide): boolean {
  try {
    const a = exactAnswer(raw), b = exactAnswer(guide.expected);
    return a.numerator === b.numerator && a.denominator === b.denominator;
  } catch { return false; }
}
