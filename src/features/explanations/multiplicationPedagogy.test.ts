import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { buildMultiplicationCheckpoints } from './multiplicationCheckpointEngine';
import { multiplicationConceptIntro, multiplicationRemediation } from './multiplicationPedagogy';

describe('natural multiplication teaching', () => {
  it('explains equal quantities before the written procedure without giving the result', () => {
    const text = multiplicationConceptIntro(33, 4, 'CM1', 'guided');
    expect(text).toContain('additionner 4 fois 33');
    expect(text).not.toContain('132');
    expect(text).not.toMatch(/commence.*unités/);
  });
  it('keeps remedial language accessible even in secondary school and for multi-digit multipliers', () => {
    expect(multiplicationConceptIntro(33, 4, '3ème', 'guided')).toContain('4 boîtes de 33 billes');
    expect(multiplicationConceptIntro(33, 4, '3ème', 'guided')).not.toContain('distributivité');
    expect(multiplicationConceptIntro(24, 13, 'CM2', 'guided')).toContain('une ligne pour chaque chiffre du bas');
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
    expect(multiplicationConceptIntro(33, 4, 'CM1', 'guided')).toContain('4 boîtes de 33 billes');
  });
  it('explains the meaning of a retained quantity and a positional decision', () => {
    const checkpoints = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 4), 'intensive');
    const write = checkpoints.find(c => c.target === 'decision-write-result')!;
    const carry = checkpoints.find(c => c.target === 'carry-sum')!;
    expect(multiplicationRemediation(write, 'full')).toContain('Dix unités font une dizaine');
    expect(multiplicationRemediation(carry, '12')).toContain('colonne précédente');
    expect(multiplicationRemediation(carry, '12')).not.toContain('13');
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
