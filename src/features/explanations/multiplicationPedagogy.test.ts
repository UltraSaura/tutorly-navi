import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { buildMultiplicationCheckpoints } from './multiplicationCheckpointEngine';
import { multiplicationConceptIntro, multiplicationRemediation, suggestMultiplicationRemediation, originalMultiplicationFeedback } from './multiplicationPedagogy';

describe('natural multiplication teaching', () => {
  it('explains equal quantities before the written procedure without giving the result', () => {
    const text = multiplicationConceptIntro(33, 4, 'CM1', 'guided');
    expect(text).toContain('4 fois la même quantité');
    expect(text).not.toContain('132');
    expect(text).not.toMatch(/commence.*unités/);
  });
  it('adapts the conceptual vocabulary for secondary school and multi-digit multipliers', () => {
    expect(multiplicationConceptIntro(33, 4, '3ème', 'guided')).toContain('distributivité');
    expect(multiplicationConceptIntro(24, 13, 'CM2', 'guided')).toContain('Chaque rang');
  });
  it('responds to a possible addition confusion without claiming a diagnosis', () => {
    const checkpoint = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 4), 'guided')[0];
    const text = multiplicationRemediation(checkpoint, '7');
    expect(text).toContain('groupes égaux');
    expect(text).not.toContain('12');
    expect(text).not.toMatch(/tu confonds|tu ne sais/i);
  });
  it('does not assume every incorrect calculation with an incoming carry is a carry error', () => {
    const checkpoint = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 4), 'independent').find(c => c.target === 'intermediate' && c.digitStep?.incomingCarry === 1);
    // Construct the same validated column if independent mode only checks one column.
    const target = checkpoint ?? { ...buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 4), 'guided')[0], digitStep: buildMultiplicationEngine(33, 4).digitSteps[1] };
    expect(multiplicationRemediation(target, '12')).toContain('retenue');
    expect(multiplicationRemediation(target, '7')).toContain('groupes égaux');
  });
  it('uses the actual operands to teach equal groups after a calculation error', () => {
    const checkpoint = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 4), 'guided').find(c => c.target === 'intermediate')!;
    const text = multiplicationRemediation(checkpoint, '10');
    expect(text).toContain('4 groupes de 3');
    expect(text).not.toContain('12');
    expect(multiplicationConceptIntro(33, 4, 'CM1', 'guided')).toContain('4 boîtes de 33 crayons');
  });
  it('explains the meaning of a retained quantity and a positional decision', () => {
    const checkpoints = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 4), 'intensive');
    const write = checkpoints.find(c => c.target === 'decision-write-result')!;
    const carry = checkpoints.find(c => c.target === 'carry-sum')!;
    expect(multiplicationRemediation(write, 'full')).toContain('regroupement');
    expect(multiplicationRemediation(carry, '12')).toContain('colonne précédente');
    expect(multiplicationRemediation(carry, '12')).not.toContain('13');
  });

  it('distinguishes CM2 guided written calculation from intensive foundational support', () => {
    const guided = multiplicationConceptIntro(33, 6, 'CM2', 'guided');
    expect(guided).toContain('calcul posé');
    expect(guided).toContain('regroupe dix unités');
    expect(guided).not.toContain('198');
    expect(multiplicationConceptIntro(33, 6, 'CM2', 'intensive')).toContain('6 boîtes de 33 crayons');
    expect(multiplicationConceptIntro(33, 6, 'CM1', 'guided')).toContain('6 boîtes de 33 crayons');
  });
  it('explains a factor submitted instead of the total at a calculation checkpoint', () => {
    const checkpoint = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 6), 'guided').find(c => c.target === 'intermediate')!;
    const text = multiplicationRemediation(checkpoint, '6');
    expect(text).toContain('6 indique le nombre de groupes');
    expect(text).toContain('3 la quantité');
    expect(text).not.toContain('18');
  });

  it('suggests existing equal-group manipulation for a factor or addition response, not every error', () => {
    const checkpoints = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 6), 'guided');
    const first = checkpoints.find(c => c.target === 'intermediate')!;
    expect(suggestMultiplicationRemediation(first, '6')).toBe('groups');
    expect(suggestMultiplicationRemediation(first, '9')).toBe('groups');
    expect(suggestMultiplicationRemediation(first, '18')).toBeUndefined();
    expect(suggestMultiplicationRemediation(first, '17')).toBeUndefined();
    expect(suggestMultiplicationRemediation(first, '')).toBeUndefined();
    const decision = checkpoints.find(c => c.kind === 'decision')!;
    expect(suggestMultiplicationRemediation(decision, '6')).toBeUndefined();
  });
  it('prioritizes carry support over a coincidental factor match', () => {
    const engine = buildMultiplicationEngine(33, 6);
    const first = buildMultiplicationCheckpoints(engine, 'guided')[0];
    const next = { ...first, digitStep: engine.digitSteps[1], expectedAnswer: '19' };
    expect(suggestMultiplicationRemediation(next, '18')).toBe('carry');
    expect(suggestMultiplicationRemediation(next, '20')).toBe('carry');
    expect(suggestMultiplicationRemediation(next, '19')).toBeUndefined();
  });

  it('uses the original homework operands without revealing the correct product', () => {
    expect(originalMultiplicationFeedback('33 × 6', '6')).toContain('6 groupes de 33');
    expect(originalMultiplicationFeedback('33 × 6', '33')).not.toContain('198');
    expect(originalMultiplicationFeedback('33 × 6', '39')).toContain('addition');
    expect(originalMultiplicationFeedback('33 × 6', '198')).toBeUndefined();
    expect(originalMultiplicationFeedback('33 × 6', '197')).toBeUndefined();
    expect(originalMultiplicationFeedback('33 + 6', '6')).toBeUndefined();
    expect(originalMultiplicationFeedback('33 × 6 + 2', '6')).toBeUndefined();
    expect(originalMultiplicationFeedback('33 × 6', '')).toBeUndefined();
    expect(originalMultiplicationFeedback('33 × 1', '33')).toBeUndefined();
  });
});

describe('explain the actual multiplier value after an incorrect row decision', () => {
  it('explains why the second line of 33 × 43 starts in the tens column', () => {
    const checkpoint = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 43), 'intensive').find(c => c.target === 'decision-row-shift')!;
    expect(checkpoint.dialogue?.situation).toContain('il vaut 40');
    const text = multiplicationRemediation(checkpoint, 'unshifted-row');
    expect(text).toContain('40 (4 × 10)');
    expect(text).toContain('un zéro à droite, sous les unités');
    expect(text).not.toContain('1320');
    expect(multiplicationRemediation(checkpoint, 'same-row')).toContain('Il faut une nouvelle ligne');
  });
  it('explains hundreds using the actual digit and two zeros', () => {
    const checkpoint = buildMultiplicationCheckpoints(buildMultiplicationEngine(23, 243), 'intensive').find(c => c.target === 'decision-row-shift' && c.digitStep?.row === 2)!;
    expect(multiplicationRemediation(checkpoint, 'unshifted-row')).toContain('200 (2 × 100)');
    expect(multiplicationRemediation(checkpoint, 'unshifted-row')).toContain('2 zéros à droite');
  });
});
