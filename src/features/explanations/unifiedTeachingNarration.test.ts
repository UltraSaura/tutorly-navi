import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { buildPrototypeEngine, parsePrototypeExpression } from '@/utils/unifiedArithmeticEngine';
import { narrateColumnOperation, narrateMultiplicationDigit, narrateMultiplicationSum } from './unifiedTeachingNarration';

import { multiplicationConceptIntro, multiplicationPlaceParts } from './multiplicationPedagogy';

const unresolved = /\b(?:undefined|null|NaN)\b|\{\{[^}]+\}\}|\$\{[^}]+\}/i;

describe('engine-bound teacher narration', () => {
  it.each([[33, 4], [242, 46]] as const)('narrates every multiplication event from %i × %i operands and carries', (left, right) => {
    const engine = buildMultiplicationEngine(left, right);
    for (const step of engine.digitSteps) {
      const narration = narrateMultiplicationDigit(step);
      expect(narration.explanation).toContain(`${step.multiplicandDigit} × ${step.multiplierDigit}`);
      if (step.incomingCarry) expect(narration.explanation).toContain(`+ ${step.incomingCarry}`);
      if (step.outgoingCarry && step.multiplicandColumn > 0) expect(narration.explanation).toContain(String(step.outgoingCarry));
      expect(`${narration.explanation} ${narration.question ?? ''} ${narration.hints.join(' ')}`).not.toMatch(unresolved);
      if (step.multiplicandColumn === 0) {
        expect(narration.question).toBe(`Combien font ${step.multiplicandDigit} × ${step.multiplierDigit} ?`);
        expect(narration.checkpointExplanation).not.toContain(String(step.intermediate));
        expect(narration.checkpointExplanation).not.toMatch(/(?:écris|inscris|note)\s+\d|(?:reporte|reporter)\s+\d/i);
      }
    }
    for (const step of engine.additionSteps) {
      const narration = narrateMultiplicationSum(step);
      const terms = [...step.addends, ...(step.incomingCarry ? [step.incomingCarry] : [])];
      expect(narration.explanation).toContain(terms.join(' + '));
      expect(narration.explanation).toContain(`= ${step.total}`);
      expect(narration.explanation).toContain(`Écris ${step.writtenDigit}`);
      expect(`${narration.explanation} ${narration.hints.join(' ')}`).not.toMatch(unresolved);
    }
  });

  it.each([
    ['247 + 185', 'addition'],
    ['758 + 496', 'addition'],
    ['326 − 157', 'subtraction'],
    ['502 − 178', 'subtraction'],
  ] as const)('keeps %s narration synchronized with the engine calculation', (expression, operation) => {
    const parsed = parsePrototypeExpression(expression);
    const engine = buildPrototypeEngine(parsed.operation, parsed.left, parsed.right);
    expect(engine.operation).toBe(operation);
    if (engine.operation !== operation) return;
    for (const step of engine.steps) {
      const narration = narrateColumnOperation(operation, step);
      if (operation === 'addition') {
        const terms = [step.topDigit, step.bottomDigit, ...(step.incoming ? [step.incoming] : [])];
        if (step.topDigit === 0 && step.bottomDigit === 0 && step.incoming > 0) {
          expect(narration.explanation).toContain(`retenue ${step.incoming}`);
          expect(narration.explanation).toContain(`Écris la retenue ${step.incoming}`);
        } else {
          expect(narration.explanation).toContain(`${terms.join(' + ')} = ${step.intermediate}`);
        }
        if (step.column === 0) expect(narration.question).toContain(terms.join(' + '));
      } else {
        expect(narration.explanation).toContain(`${step.topDigit} − ${step.bottomDigit} = ${step.intermediate}`);
        if (step.action === 'borrow') expect(narration.explanation).toContain('Échange');
      }
      expect(`${narration.explanation} ${narration.question ?? ''} ${narration.hints.join(' ')}`).not.toMatch(unresolved);
      if (step.column === 0) {
        expect(narration.checkpointExplanation).not.toContain(`= ${step.intermediate}`);
      }
    }
  });
});


describe('accessible multiplication concept before the written method', () => {
  it.each(['CM1', 'CM2', '6e', '3eme', 'terminale', undefined])('uses clear concrete language at %s', grade => {
    const intro = multiplicationConceptIntro(33, 4, grade, 'guided');
    expect(intro).toContain('4 boîtes de 33 billes');
    expect(intro).toContain('additionner 4 fois 33');
    expect(intro).not.toMatch(/distributivité|132|12 unités/);
    expect(multiplicationPlaceParts(33)).toEqual([30, 3]);
  });
  it('handles hundreds, zero digits and multi-digit multipliers without fabricating a result', () => {
    expect(multiplicationPlaceParts(105)).toEqual([100, 5]);
    expect(multiplicationPlaceParts(0)).toEqual([]);
    expect(multiplicationConceptIntro(24, 13, '3eme', 'guided')).toContain('une ligne pour chaque chiffre du bas');
    expect(multiplicationConceptIntro(0, 9, 'CM1', 'guided')).not.toContain('distributivité');
  });
});
