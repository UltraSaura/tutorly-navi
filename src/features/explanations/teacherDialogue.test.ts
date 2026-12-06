import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { buildMultiplicationCheckpoints, checkpointFeedback } from './multiplicationCheckpointEngine';
import {
  derivePresentation, isCorrectFeedback, multiplicationCompletionPraise, multiplicationConsequence,
  multiplicationExpression, multiplicationInstruction, multiplicationLead, multiplicationWriteAction,
  sumConsequence, sumInstruction, sumLead,
} from './teacherDialogue';

const context = (lastInRow: boolean, multiRow = false) => ({ lastInRow, multiRow });

describe('pedagogical presentation states', () => {
  const base = { checkpointActive: false, checkpointResolved: false, retryFeedbackShown: false, eventKind: 'calculation' as const, eventIndex: 1 };
  it('tells the student to observe while the teacher demonstrates', () => {
    expect(derivePresentation({ ...base, eventKind: 'intro', eventIndex: 0 })).toMatchObject({ state: 'observe', cue: 'Regarde', inputActive: false });
  });
  it('activates the response only at an unanswered checkpoint', () => {
    expect(derivePresentation({ ...base, checkpointActive: true })).toMatchObject({ state: 'interact', inputActive: true });
    expect(derivePresentation({ ...base, checkpointActive: true, checkpointResolved: true })).toMatchObject({ state: 'feedback', outcome: 'correct', cue: 'Bien joué', inputActive: false });
  });
  it('keeps the response active after a wrong answer', () => {
    expect(derivePresentation({ ...base, checkpointActive: true, retryFeedbackShown: true })).toMatchObject({ state: 'feedback', outcome: 'retry', cue: 'Réessayons ensemble', inputActive: true });
  });
  it('moves on without a separate feedback screen between demonstrated steps', () => {
    expect(derivePresentation({ ...base, eventIndex: 3 })).toMatchObject({ state: 'progress', cue: 'Continuons' });
  });
  it('recognises validated-answer messages only', () => {
    expect(isCorrectFeedback('Exact ! 12 unités, c’est 1 dizaine et 2 unités.')).toBe(true);
    expect(isCorrectFeedback('Correct : 12. On peut continuer.')).toBe(true);
    expect(isCorrectFeedback('C’est un peu trop grand.')).toBe(false);
    expect(isCorrectFeedback('Correction : regarde la retenue.')).toBe(false);
    expect(isCorrectFeedback(null)).toBe(false);
  });
});

describe('teacher dialogue for 33 × 4, generated from the engine', () => {
  const [units, tens] = buildMultiplicationEngine(33, 4).digitSteps;
  it('follows the teacher–student sequence', () => {
    expect(multiplicationLead(units, context(false))).toBe('On commence par les unités, à droite.');
    expect(multiplicationInstruction(units)).toBe('Multiplie 3 par 4.');
    expect(multiplicationExpression(units)).toBe('3 × 4');
    expect(multiplicationConsequence(units)).toBe('Exact ! 12 unités, c’est 1 dizaine et 2 unités.');
    expect(multiplicationLead(tens, context(true))).toBe('Passons aux dizaines. N’oublie pas la retenue.');
    expect(multiplicationInstruction(tens)).toBe('Multiplie 3 par 4, puis ajoute 1.');
    expect(multiplicationExpression(tens)).toBe('3 × 4 + 1');
    expect(multiplicationCompletionPraise([units, tens])).toBe('Bravo ! Tu as compris comment utiliser les retenues.');
  });
  it('describes what the board writes after a validated answer', () => {
    expect(multiplicationWriteAction(units, context(false))).toBe('J’écris 2 dans la colonne des unités et je garde 1 en retenue pour la colonne suivante.');
    expect(multiplicationWriteAction(tens, context(true))).toBe('J’écris 3 dans la colonne des dizaines et 1 juste à gauche, dans celle des centaines.');
  });
});

describe('teacher dialogue stays dynamic and never leaks the answer', () => {
  it.each([[23, 3], [47, 3], [126, 5], [105, 4], [999, 9], [24, 13], [206, 14], [242, 46]])('%i × %i', (left, right) => {
    const engine = buildMultiplicationEngine(left, right);
    const multiRow = engine.multiplierDigits.length > 1;
    engine.digitSteps.forEach(step => {
      const before = `${multiplicationLead(step, context(false, multiRow))} ${multiplicationInstruction(step)} ${multiplicationExpression(step)}`;
      const product = step.multiplicandDigit * step.multiplierDigit;
      const operands = [step.multiplicandDigit, step.multiplierDigit, step.incomingCarry];
      if (!operands.includes(step.intermediate)) expect(before).not.toMatch(new RegExp(`(?<!\\d)${step.intermediate}(?!\\d)`));
      expect(multiplicationInstruction(step)).toContain(`Multiplie ${step.multiplicandDigit} par ${step.multiplierDigit}`);
      expect(multiplicationInstruction(step).includes('puis ajoute')).toBe(step.incomingCarry > 0);
      expect(multiplicationConsequence(step)).toMatch(/^Exact ! /);
      expect(multiplicationConsequence(step)).toContain(String(step.intermediate));
      expect(product + step.incomingCarry).toBe(step.intermediate);
    });
    if (multiRow) engine.additionSteps.forEach(step => {
      expect(sumInstruction(step).includes('retenue')).toBe(step.incomingCarry > 0);
      expect(sumLead(step)).not.toMatch(/\d/);
      expect(sumConsequence(step)).toContain(String(step.total));
    });
  });
  it('praises column work when no carry was needed', () => {
    expect(multiplicationCompletionPraise(buildMultiplicationEngine(23, 3).digitSteps)).toBe('Bravo ! Tu sais multiplier colonne par colonne.');
  });
  it('uses singular place names for 0 and 1', () => {
    const [units] = buildMultiplicationEngine(25, 4).digitSteps;
    expect(multiplicationConsequence(units)).toBe('Exact ! 20 unités, c’est 2 dizaines et 0 unité.');
  });
});

describe('contextual feedback after a wrong answer', () => {
  const checkpoints = buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 4), 'guided');
  const [units, tens] = checkpoints;
  it('names the forgotten carry only when the answer shows it', () => {
    expect(checkpointFeedback(tens, '12')).toContain('N’oublie pas la retenue');
    expect(checkpointFeedback(tens, '14')).toBe('Tu as ajouté la retenue deux fois. Ajoute-la une seule fois.');
  });
  it('stays neutral and suggests a strategy when the mistake is ambiguous', () => {
    expect(checkpointFeedback(units, '10')).toBe('C’est un peu trop petit. Essaie de compter 4 groupes de 3.');
    expect(checkpointFeedback(units, '15')).not.toMatch(/retenue/);
    expect(checkpointFeedback(tens, '20')).toBe('C’est un peu trop grand. Calcule d’abord 3 × 4, puis ajoute la retenue.');
  });
  it('never reveals the expected answer', () => {
    for (const checkpoint of checkpoints) for (const guess of ['0', '7', '10', '12', '14', '20', 'abc']) {
      if (guess === checkpoint.expectedAnswer) continue;
      expect(checkpointFeedback(checkpoint, guess)).not.toMatch(new RegExp(`(?<!\\d)${checkpoint.expectedAnswer}(?!\\d)`));
    }
  });
});
