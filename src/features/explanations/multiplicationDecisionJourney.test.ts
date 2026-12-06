import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { buildMultiplicationCheckpoints, checkpointFeedback, shouldReduceSupport, type MultiplicationCheckpoint } from './multiplicationCheckpointEngine';
import { buildDecisionChoices, classifyCheckpointEvidence, decisionRetryFeedback, validateDecisionChoices } from './decisionCheckpoint';
import { derivePresentation, isCorrectFeedback, STUDENT_TURN_LABEL } from './teacherDialogue';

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

describe('multi-digit multiplier: new line, shift and addition of the lines', () => {
  const targets = (steps: MultiplicationCheckpoint[]) => steps.map(step => `${step.eventKind === 'sum' ? 's' : 'c'}${step.stepIndex}:${step.target}`);
  const sumSteps = (steps: MultiplicationCheckpoint[]) => steps.filter(step => step.eventKind === 'sum');

  it('24 × 13 with complete guidance: every procedural step is the learner’s decision', () => {
    const steps = journey(24, 13, 'intensive');
    expect(targets(steps)).toEqual([
      'c0:decision-start-column', 'c0:intermediate', 'c0:decision-write-result',
      'c1:decision-next-step', 'c1:multiplication-fact', 'c1:decision-missing-operation', 'c1:carry-sum',
      'c2:decision-next-step', 'c2:decision-row-shift', 'c2:intermediate',
      'c3:decision-next-step', 'c3:intermediate', 'c3:decision-completion',
      's0:decision-start-column', 's0:addition-total',
      's1:decision-next-step', 's1:addition-total', 's1:decision-write-result',
      's2:addition-fact', 's2:decision-missing-operation', 's2:carry-sum', 's2:decision-completion',
    ]);
    const answers = Object.fromEntries(steps.map(step => [`${step.eventKind === 'sum' ? 's' : 'c'}${step.stepIndex}:${step.target}`, step.kind === 'decision' ? correctLabel(step) : step.expectedAnswer]));
    expect(answers['c2:decision-next-step']).toBe('Je multiplie le nombre du haut par le chiffre des dizaines du bas.');
    expect(answers['c2:decision-row-shift']).toBe('Sur une nouvelle ligne, à partir de la colonne des dizaines.');
    expect(answers['c3:decision-completion']).toBe('J’additionne les lignes obtenues.');
    expect(answers['s1:addition-total']).toBe('11');
    expect(answers['s1:decision-write-result']).toBe('J’écris 1 et je retiens 1 centaine.');
    expect(answers['s2:addition-fact']).toBe('2');
    expect(answers['s2:decision-missing-operation']).toBe('J’ajoute la retenue de 1.');
    expect(answers['s2:carry-sum']).toBe('3');
    expect(answers['s2:decision-completion']).toBe('Rien : toutes les colonnes sont additionnées, je lis le résultat.');
  });

  it('206 × 14: zeros in the top number and a sum without carry', () => {
    const steps = journey(206, 14, 'intensive');
    expect(steps.filter(step => step.target === 'decision-row-shift')).toHaveLength(1);
    expect(sumSteps(steps).map(step => step.target)).toEqual(['decision-start-column', 'addition-total', 'decision-next-step', 'addition-total', 'addition-total', 'addition-total', 'decision-completion']);
    expect(sumSteps(steps).filter(step => step.kind !== 'decision').map(step => step.expectedAnswer)).toEqual(['4', '8', '8', '2']);
    // 0 × 4 with a carry of 2: the product is asked without the carry, then the learner notices it.
    const zero = steps.find(step => step.target === 'multiplication-fact' && step.stepIndex === 1)!;
    expect(zero.expectedAnswer).toBe('0');
    expect(`${zero.question} ${zero.dialogue!.situation}`).not.toMatch(/retenue/);
  });

  it('the new-line decision is not announced by what precedes it', () => {
    for (const [left, right] of [[24, 13], [206, 14], [242, 46], [105, 20]] as const) {
      const steps = journey(left, right, 'intensive');
      const index = steps.findIndex(step => step.target === 'decision-row-shift');
      const before = steps[index - 1];
      expect(before.target).toBe('decision-next-step');
      expect(`${before.dialogue!.success} ${before.dialogue!.afterLine} ${steps[index].dialogue!.situation} ${steps[index].question}`).not.toMatch(/nouvelle ligne|décal|zéro|colonne des/);
      expect(labels(steps[index])).toContain('Sur une nouvelle ligne, à partir de la colonne des unités.');
    }
  });

  it('the carry of an addition column is not mentioned before the learner decides to add it', () => {
    for (const [left, right] of [[24, 13], [242, 46], [95, 11], [99, 99]] as const) {
      const steps = journey(left, right, 'intensive');
      steps.forEach((step, index) => {
        if (step.eventKind !== 'sum' || step.target !== 'decision-missing-operation') return;
        const fact = steps[index - 1];
        expect(fact.target).toBe('addition-fact');
        expect(`${fact.question} ${fact.dialogue!.situation} ${fact.dialogue!.expression} ${fact.dialogue!.success} ${fact.hints.join(' ')} ${step.dialogue!.situation} ${step.question}`).not.toMatch(/retenue/);
        expect(fact.expectedAnswer).toBe(String(step.sumStep!.addends.reduce((total, digit) => total + digit, 0)));
        expect(steps[index + 1].expectedAnswer).toBe(String(step.sumStep!.total));
      });
    }
  });

  it('95 × 11: a carry left after the last column is placed by the learner', () => {
    const steps = journey(95, 11, 'guided');
    const last = steps.at(-1)!;
    expect(last.target).toBe('decision-final-carry');
    expect(last.dialogue!.situation).toBe('Toutes les colonnes des lignes sont additionnées. Il reste une retenue de 1.');
    expect(correctLabel(last)).toBe('Je l’écris dans une nouvelle colonne, à gauche du résultat.');
    expect(validateDecisionChoices(last.decision!)).toEqual([]);
  });

  it('multiple carries and equal written/carry digits keep three distinct options', () => {
    for (const [left, right] of [[99, 99], [242, 46], [56, 24], [37, 33], [95, 11]] as const) {
      for (const step of journey(left, right, 'intensive')) {
        if (step.kind !== 'decision') continue;
        expect(validateDecisionChoices(step.decision!)).toEqual([]);
        expect(new Set(labels(step)).size).toBe(3);
      }
    }
    // 7 + 4 = 11 tens: « écrire 1, retenir 1 centaine » and its mirror must stay different.
    const eleven = journey(24, 13, 'intensive').find(step => step.eventKind === 'sum' && step.target === 'decision-write-result')!;
    expect(eleven.sumStep!.total).toBe(11);
    expect(new Set(labels(eleven)).size).toBe(3);
    // Swapping two equal digits would describe the correct action a second time.
    expect(eleven.decision!.options.some(option => option.id === 'swapped')).toBe(false);
    const multiplicationEleven = journey(37, 3, 'intensive').find(step => step.target === 'decision-write-result' && step.digitStep?.intermediate === 11 && !labels(step)[0].includes(' aux '));
    if (multiplicationEleven) expect(multiplicationEleven.decision!.options.some(option => option.id === 'swapped')).toBe(false);
    for (const step of journey(24, 13, 'intensive')) if (step.target === 'decision-write-result') {
      const correct = correctLabel(step).replace(/ (unité|dizaine|centaine|millier)s?\.$/, '.');
      expect(labels(step).filter(label => label.replace(/ (unité|dizaine|centaine|millier)s?\.$/, '.') === correct)).toHaveLength(1);
    }
  });

  it('guided support asks each essential decision once, including the new line and adding the lines', () => {
    expect(targets(journey(24, 13, 'guided')).filter(target => target.includes('decision'))).toEqual([
      'c0:decision-write-result', 'c1:decision-missing-operation', 'c2:decision-row-shift', 'c3:decision-completion',
      's1:decision-write-result', 's2:decision-missing-operation',
    ]);
    expect(journey(24, 13, 'independent')).toHaveLength(1);
  });
});

describe('guided support follows the learner’s difficulty', () => {
  const guided = (left: number, right: number, focus: MultiplicationCheckpoint['target'][]) => buildMultiplicationCheckpoints(buildMultiplicationEngine(left, right), 'guided', { focus });

  it('asks again the kind of decision that was difficult, on every later column', () => {
    const base = journey(999, 9, 'guided').filter(step => step.target === 'decision-write-result');
    const focused = guided(999, 9, ['decision-write-result']).filter(step => step.target === 'decision-write-result');
    expect(base).toHaveLength(1);
    expect(focused).toHaveLength(3);
  });

  it('is not limited to carries: the order of the columns can become the focus', () => {
    expect(journey(126, 5, 'guided').some(step => step.target === 'decision-next-step')).toBe(false);
    expect(guided(126, 5, ['decision-next-step']).filter(step => step.target === 'decision-next-step')).toHaveLength(2);
  });

  it('does not reduce support on correct calculations alone', () => {
    expect(shouldReduceSupport({ mode: 'guided', calculationStreak: 5, unaidedDecisions: 0, decisionDifficulties: 0 })).toBe(false);
    expect(shouldReduceSupport({ mode: 'guided', calculationStreak: 2, unaidedDecisions: 2, decisionDifficulties: 0 })).toBe(true);
    expect(shouldReduceSupport({ mode: 'guided', calculationStreak: 2, unaidedDecisions: 3, decisionDifficulties: 1 })).toBe(false);
    expect(shouldReduceSupport({ mode: 'intensive', calculationStreak: 2, unaidedDecisions: 1, decisionDifficulties: 0 })).toBe(true);
    expect(shouldReduceSupport({ mode: 'intensive', calculationStreak: 1, unaidedDecisions: 4, decisionDifficulties: 0 })).toBe(false);
    expect(shouldReduceSupport({ mode: 'independent', calculationStreak: 9, unaidedDecisions: 9, decisionDifficulties: 0 })).toBe(false);
  });
});

describe('direct interaction and turn-taking', () => {
  it('the first decision can be answered on the board with the same option ids as the listed choices', () => {
    const start = journey(126, 5, 'intensive')[0];
    expect(start.boardTargets).toEqual({ kind: 'column', positionByOption: { units: 0, highest: 2 } });
    for (const optionId of Object.keys(start.boardTargets!.positionByOption)) expect(start.decision!.options.map(option => option.id)).toContain(optionId);
    expect(start.boardTargets!.positionByOption[start.expectedAnswer]).toBe(0);
    expect(journey(126, 5, 'intensive').filter(step => step.boardTargets)).toHaveLength(1);
  });

  it('never says « Regarde » while the learner has to answer', () => {
    const base = { checkpointActive: true, checkpointResolved: false, retryFeedbackShown: false, eventKind: 'calculation' as const, eventIndex: 2 };
    expect(derivePresentation(base)).toMatchObject({ state: 'interact', inputActive: true });
    expect(derivePresentation(base).cue).not.toBe('Regarde');
    expect(derivePresentation({ ...base, retryFeedbackShown: true }).cue).not.toBe('Regarde');
    expect(STUDENT_TURN_LABEL).toBe('À toi !');
    // Once every choice is exhausted the step is explained: the learner reads and no longer answers.
    expect(derivePresentation({ ...base, retryFeedbackShown: true, demonstrationShown: true })).toMatchObject({ state: 'observe', cue: 'Regarde', inputActive: false });
  });
});
