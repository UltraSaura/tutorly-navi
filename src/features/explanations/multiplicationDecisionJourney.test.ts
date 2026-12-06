import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { buildMultiplicationCheckpoints, checkpointFeedback, type MultiplicationCheckpoint } from './multiplicationCheckpointEngine';
import { buildDecisionChoices, classifyCheckpointEvidence, decisionRetryFeedback, validateDecisionChoices } from './decisionCheckpoint';
import { isCorrectFeedback } from './teacherDialogue';

const journey = (left: number, right: number, mode: 'guided' | 'intensive' | 'independent') => buildMultiplicationCheckpoints(buildMultiplicationEngine(left, right), mode);
const labels = (checkpoint: MultiplicationCheckpoint) => checkpoint.decision!.options.map(option => option.label);
const correctLabel = (checkpoint: MultiplicationCheckpoint) => checkpoint.decision!.options.find(option => option.id === checkpoint.expectedAnswer)!.label;
const samples: Array<[number, number]> = [[33, 4], [23, 4], [47, 3], [126, 5], [23, 3], [105, 4], [99, 9], [999, 9], [24, 13], [206, 14], [0, 9], [242, 46], [55, 2], [11, 9], [305, 7], [68, 4]];

describe('decision-based journey for 33 × 4 (reference example, generated from the engine)', () => {
  const steps = journey(33, 4, 'intensive');

  it('follows steps A to I: decide, calculate, decide what the result means', () => {
    expect(steps.map(step => step.target)).toEqual([
      'decision-start-column', 'intermediate', 'decision-write-result',
      'decision-next-step', 'multiplication-fact', 'decision-missing-operation', 'carry-sum', 'decision-write-result',
      'decision-completion',
    ]);
    expect(steps.map(step => step.kind ?? 'calculation')).toEqual(['decision', 'calculation', 'decision', 'decision', 'calculation', 'decision', 'calculation', 'decision', 'decision']);
  });

  it('A — asks where to begin with the three requested choices', () => {
    expect(steps[0].question).toBe('Par quelle colonne dois-tu commencer ?');
    expect([...labels(steps[0])].sort()).toEqual(['Les dizaines.', 'Les unités.', 'Peu importe.']);
    expect(correctLabel(steps[0])).toBe('Les unités.');
  });

  it('B and C — accepts 12, then asks what to do with 12 units', () => {
    expect(steps[1].expectedAnswer).toBe('12');
    expect(steps[2].dialogue!.situation).toBe('Tu as obtenu 12 unités.');
    expect(steps[2].question).toBe('Que fais-tu maintenant ?');
    expect([...labels(steps[2])].sort()).toEqual(['J’écris 1 et je retiens 2.', 'J’écris 12 dans la colonne des unités.', 'J’écris 2 et je retiens 1 dizaine.']);
    expect(correctLabel(steps[2])).toBe('J’écris 2 et je retiens 1 dizaine.');
  });

  it('D and E — the learner names the next operation, then calculates the product without the carry', () => {
    expect(steps[3].question).toBe('Quelle est la prochaine étape ?');
    expect(correctLabel(steps[3])).toBe('Je multiplie le chiffre des dizaines par 4.');
    expect(steps[4].expectedAnswer).toBe('12');
    expect(`${steps[4].question} ${steps[4].dialogue!.situation} ${steps[4].dialogue!.expression} ${steps[4].hints.join(' ')}`).not.toMatch(/retenue|\+/);
  });

  it('F and G — the learner notices the carry alone, then adds it', () => {
    expect(steps[5].dialogue!.situation).toBe('Tu as obtenu 12 dizaines.');
    expect(steps[5].question).toBe('Que dois-tu faire maintenant ?');
    expect([...labels(steps[5])].sort()).toEqual(['Je multiplie encore par 4.', 'J’ajoute la retenue de 1.', 'J’écris directement 12.']);
    expect(steps[6].dialogue!.expression).toBe('12 + 1');
    expect(steps[6].expectedAnswer).toBe('13');
  });

  it('H and I — the learner places 13 tens, then recognises that the calculation is finished', () => {
    expect(steps[7].question).toBe('Comment écris-tu 13 dizaines dans le résultat ?');
    expect(correctLabel(steps[7])).toBe('J’écris 3 aux dizaines et 1 aux centaines.');
    expect(steps[8].revealStage).toBe('after-write');
    expect(correctLabel(steps[8])).toBe('Rien : le calcul est terminé, je lis le résultat.');
  });

  it('asks « combien de chiffres dans une colonne ? » when the learner writes 12 in the units column', () => {
    const wrong = steps[2].decision!.options.find(option => option.label.startsWith('J’écris 12'))!;
    expect(checkpointFeedback(steps[2], wrong.id)).toBe('Combien de chiffres peut-on écrire dans une seule colonne du résultat ?');
  });
});

describe('questions never reveal their own answer', () => {
  it.each(samples)('%s × %s: nothing shown before a decision names the correct option', (left, right) => {
    for (const mode of ['guided', 'intensive'] as const) {
      const steps = journey(left, right, mode);
      steps.forEach((step, index) => {
        if (step.kind !== 'decision') return;
        const correct = correctLabel(step);
        const before = `${step.dialogue!.situation} ${step.question}`;
        expect(before).not.toContain(correct);
        if (step.target === 'decision-missing-operation') {
          // Everything said on this column before the decision stays silent about the carry.
          const earlier = steps.slice(0, index).filter(candidate => candidate.eventRef === step.eventRef && candidate.target !== 'decision-next-step');
          for (const candidate of earlier) expect(`${candidate.dialogue?.situation ?? ''} ${candidate.question} ${candidate.dialogue?.success ?? ''} ${candidate.dialogue?.afterLine ?? ''}`).not.toMatch(/retenue/);
          expect(`${step.dialogue!.situation} ${step.question}`).not.toMatch(/retenue/);
        }
        if (step.target === 'decision-write-result') {
          const calculation = steps[index - 1];
          expect(calculation.dialogue!.success).not.toMatch(/retien|J’écris|c’est/);
        }
        for (const reconsider of Object.values(step.decision!.reconsider)) expect(reconsider).not.toContain(correct);
      });
    }
  });
});

describe('meaningful answer choices', () => {
  it.each(samples)('%s × %s: one correct option, no duplicates, validated success message', (left, right) => {
    for (const step of journey(left, right, 'intensive')) {
      if (step.kind !== 'decision') { expect(step.decision).toBeUndefined(); continue; }
      expect(validateDecisionChoices(step.decision!)).toEqual([]);
      expect(step.decision!.options.length).toBe(3);
      expect(step.expectedAnswer).toBe(step.decision!.correctOptionId);
      expect(isCorrectFeedback(step.dialogue!.success)).toBe(true);
      expect(step.hints).toHaveLength(3);
      for (const option of step.decision!.options) {
        if (option.id !== step.expectedAnswer) expect(isCorrectFeedback(decisionRetryFeedback(step.decision!, option.id))).toBe(false);
      }
    }
  });

  it('never offers the same text twice when the written digit equals the carry (11)', () => {
    // 11 × ... gives totals such as 11 where « écrire 1, retenir 1 » and its mirror would be identical.
    const step = journey(37, 3, 'intensive').find(candidate => candidate.target === 'decision-write-result' && candidate.digitStep!.intermediate === 11)!;
    expect(step).toBeDefined();
    expect(new Set(labels(step)).size).toBe(3);
  });

  it('moves the correct option around between situations and keeps it stable for the same situation', () => {
    const positions = new Set<number>();
    for (const [left, right] of samples) for (const step of journey(left, right, 'intensive')) {
      if (step.kind === 'decision') positions.add(step.decision!.options.findIndex(option => option.id === step.expectedAnswer));
    }
    expect([...positions].sort()).toEqual([0, 1, 2]);
    expect(journey(33, 4, 'intensive')).toEqual(journey(33, 4, 'intensive'));
  });

  it('drops distractors that repeat the correct option or each other', () => {
    const choices = buildDecisionChoices(0, { id: 'a', label: 'J’ajoute 1.' }, [{ id: 'b', label: 'j’ajoute 1' }, { id: 'c', label: 'J’écris 12.' }, { id: 'd', label: 'J’écris 12 .' }, { id: 'e', label: 'Je multiplie.' }]);
    expect(choices.options.map(option => option.id).sort()).toEqual(['a', 'c', 'e']);
    expect(() => buildDecisionChoices(0, { id: 'a', label: 'Oui.' }, [{ id: 'b', label: 'oui' }])).toThrow();
  });
});

describe('the number of checkpoints adapts to the support the learner needs', () => {
  it('intensive asks every decision, guided only the carry decisions, independent none', () => {
    const decisions = (mode: 'guided' | 'intensive' | 'independent') => journey(33, 4, mode).filter(step => step.kind === 'decision').map(step => step.target);
    expect(decisions('intensive')).toHaveLength(6);
    expect(decisions('guided')).toEqual(['decision-write-result', 'decision-missing-operation']);
    expect(decisions('independent')).toEqual([]);
    expect(journey(33, 4, 'independent')).toHaveLength(1);
  });

  it('guided asks each carry decision once, then lets the learner calculate directly', () => {
    const guided = journey(126, 5, 'guided');
    expect(guided.map(step => step.target)).toEqual(['intermediate', 'decision-write-result', 'multiplication-fact', 'decision-missing-operation', 'carry-sum', 'intermediate']);
    expect(guided.at(-1)!.expectedAnswer).toBe('6');
  });

  it('asks no carry decision when the calculation has no carry', () => {
    expect(journey(23, 3, 'guided').every(step => step.kind !== 'decision')).toBe(true);
    expect(journey(23, 3, 'intensive').map(step => step.target)).toEqual(['decision-start-column', 'intermediate', 'decision-next-step', 'intermediate', 'decision-completion']);
  });

  it('asks the learner to add the lines of a two-digit multiplier', () => {
    const steps = journey(24, 13, 'intensive');
    const completion = steps.find(step => step.target === 'decision-completion')!;
    expect(correctLabel(completion)).toBe('J’additionne les lignes obtenues.');
    const newRow = steps.find(step => step.target === 'decision-next-step' && step.digitStep!.row === 1 && step.digitStep!.multiplicandColumn === 0)!;
    expect(correctLabel(newRow)).toBe('Je multiplie le nombre du haut par le chiffre des dizaines du bas.');
  });
});

describe('reasoning and calculation evidence stay separate', () => {
  const unaided = { previousIncorrectAttempts: 0, hintsUsed: 0, demonstrationViewed: false };
  it('records an unaided decision as a correct procedural decision, never as independent mastery', () => {
    expect(classifyCheckpointEvidence({ kind: 'decision', ...unaided })).toEqual({ eventKind: 'correct_attempt', evidenceClass: 'correct', facet: 'procedural_decision', assisted: false });
  });
  it('records an unaided calculation as independent numerical evidence', () => {
    expect(classifyCheckpointEvidence({ kind: 'calculation', ...unaided })).toEqual({ eventKind: 'independent_success', evidenceClass: 'independent', facet: 'numerical_calculation', assisted: false });
  });
  it.each([
    { ...unaided, previousIncorrectAttempts: 1 }, { ...unaided, hintsUsed: 1 }, { ...unaided, demonstrationViewed: true }, { ...unaided, guidedSupportUsed: true },
  ])('classifies a helped decision as assisted', input => {
    expect(classifyCheckpointEvidence({ kind: 'decision', ...input })).toMatchObject({ eventKind: 'assisted_success', evidenceClass: 'assisted', facet: 'procedural_decision', assisted: true });
  });
});
