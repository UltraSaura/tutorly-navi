import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { buildMultiplicationCheckpoints, checkpointFeedback } from './multiplicationCheckpointEngine';
import {
  derivePresentation, isCorrectFeedback, multiplicationCompletionPraise, multiplicationConsequence,
  multiplicationExpression, multiplicationInstruction, multiplicationLead, multiplicationWriteAction,
  sumConsequence, sumInstruction, sumLead,
} from './teacherDialogue';
import { columnCompletionPraise, columnConsequence, columnDemonstration, columnExpression, columnInstruction, columnLead, columnRetryFeedback, columnWriteAction, divisionConsequence } from './teacherDialogue';
import { buildAdditionEngine, buildDivisionEngine, buildSubtractionEngine } from '@/utils/unifiedArithmeticEngine';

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
    expect(multiplicationLead(units, context(false))).toBe('Commençons par les unités : multiplie le 3 en haut à droite par le 4 du bas.');
    expect(multiplicationInstruction(units)).toBe('Multiplie 3 par 4.');
    expect(multiplicationExpression(units)).toBe('3 × 4');
    expect(multiplicationConsequence(units)).toBe('Exact ! 12 unités, c’est 1 dizaine et 2 unités.');
    expect(multiplicationLead(tens, context(true))).toBe('Passe aux dizaines, une colonne à gauche : multiplie le 3 du haut par le 4 du bas. Ajoute ensuite la retenue 1.');
    expect(multiplicationLead(tens, { ...context(true), neutral: true })).not.toMatch(/retenue/);
    expect(multiplicationInstruction(tens)).toBe('Multiplie 3 par 4, puis ajoute 1.');
    expect(multiplicationExpression(tens)).toBe('3 × 4 + 1');
    expect(multiplicationCompletionPraise([units, tens])).toMatch(/retenue représente une quantité/);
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
    expect(multiplicationCompletionPraise(buildMultiplicationEngine(23, 3).digitSteps)).toMatch(/chaque colonne représente une partie/);
    expect(multiplicationCompletionPraise(buildMultiplicationEngine(23, 3).digitSteps)).not.toMatch(/Tu sais|Tu as compris/i);
  });
  it('uses singular place names for 0 and 1', () => {
    const [units] = buildMultiplicationEngine(25, 4).digitSteps;
    expect(multiplicationConsequence(units)).toBe('Exact ! 20 unités, c’est 2 dizaines et 0 unité.');
  });
});

describe('contextual feedback after a wrong answer', () => {
  const checkpoints = [...buildMultiplicationCheckpoints(buildMultiplicationEngine(33, 4), 'guided'), ...buildMultiplicationCheckpoints(buildMultiplicationEngine(126, 5), 'guided')];
  const units = checkpoints[0];
  // Once the learner has decided alone to add a carry, later columns ask for the whole calculation: 1 × 5 + 1.
  const hundreds = checkpoints.at(-1)!;
  it('names the forgotten carry only when the answer shows it', () => {
    expect(hundreds.target).toBe('intermediate');
    expect(checkpointFeedback(hundreds, '5')).toContain('N’oublie pas la retenue');
    expect(checkpointFeedback(hundreds, '7')).toBe('Tu as ajouté la retenue deux fois. Ajoute-la une seule fois.');
  });
  it('stays neutral and suggests a strategy when the mistake is ambiguous', () => {
    expect(checkpointFeedback(units, '10')).toBe('C’est un peu trop petit. Essaie de compter 4 groupes de 3.');
    expect(checkpointFeedback(units, '15')).not.toMatch(/retenue/);
    expect(checkpointFeedback(hundreds, '20')).toBe('C’est un peu trop grand. Calcule d’abord 1 × 5, puis ajoute la retenue.');
  });
  it('never reveals the expected answer', () => {
    for (const checkpoint of checkpoints) for (const guess of ['0', '7', '10', '12', '14', '20', 'abc']) {
      if (guess === checkpoint.expectedAnswer) continue;
      expect(checkpointFeedback(checkpoint, guess)).not.toMatch(new RegExp(`(?<!\\d)${checkpoint.expectedAnswer}(?!\\d)`));
    }
  });
});

describe('teacher dialogue for addition, generated from the engine', () => {
  const engine = buildAdditionEngine(247, 185);
  const [units, tens, hundreds] = engine.steps;
  it('follows the teacher–student sequence for 247 + 185', () => {
    expect(columnLead('addition', units, engine)).toBe('On commence par les unités, à droite.');
    expect(columnInstruction('addition', units)).toBe('Additionne 7 et 5.');
    expect(columnExpression('addition', units)).toBe('7 + 5');
    expect(columnConsequence('addition', units)).toBe('Exact ! 12 unités, c’est 1 dizaine et 2 unités.');
    expect(columnWriteAction('addition', units)).toBe('J’écris 2 dans la colonne des unités et je garde 1 en retenue pour la colonne suivante.');
    expect(columnLead('addition', tens, engine)).toBe('Passons aux dizaines. N’oublie pas la retenue.');
    expect(columnInstruction('addition', tens)).toBe('Additionne 4 et 8, puis ajoute la retenue 1.');
    expect(columnDemonstration('addition', hundreds, engine)).toBe('Passons aux centaines. N’oublie pas la retenue. 2 + 1 + 1 = 4. J’écris 4 dans la colonne des centaines.');
    expect(columnCompletionPraise('addition', engine.steps)).toBe('Bravo ! Tu as compris comment utiliser les retenues.');
    expect(columnCompletionPraise('addition', buildAdditionEngine(21, 34).steps)).toBe('Bravo ! Tu sais additionner colonne par colonne.');
  });
  it('writes the last carry in a new column without asking for a sum', () => {
    const last = buildAdditionEngine(758, 496).steps.at(-1)!;
    expect(columnExpression('addition', last)).toBeNull();
    expect(columnDemonstration('addition', last, buildAdditionEngine(758, 496))).toBe('Il reste une retenue : elle ouvre une nouvelle colonne, à gauche. J’écris 1 dans la colonne des milliers.');
  });
  it('names a mistake only when the answer establishes it', () => {
    expect(columnRetryFeedback('addition', tens, '12')).toBe('N’oublie pas la retenue : ajoute-la au total de cette colonne.');
    expect(columnRetryFeedback('addition', tens, '14')).toBe('Tu as ajouté la retenue deux fois. Ajoute-la une seule fois.');
    expect(columnRetryFeedback('addition', units, '2')).toBe('Tu as donné seulement le chiffre des unités. Écris le total entier de la colonne.');
    expect(columnRetryFeedback('addition', units, '11')).toBe('C’est un peu trop petit. Pars de 7 et avance de 5.');
    expect(columnRetryFeedback('addition', units, '15')).not.toMatch(/retenue/);
    expect(columnRetryFeedback('addition', units, 'abc')).toBe('Écris ta réponse avec des chiffres, puis valide.');
  });
});

describe('teacher dialogue for subtraction, generated from the engine', () => {
  const engine = buildSubtractionEngine(326, 157);
  const [units, tens] = engine.steps;
  it('explains the exchange before the learner calculates 326 − 157', () => {
    expect(columnLead('subtraction', units, engine)).toBe('On commence par les unités, à droite. 6 est plus petit que 7 : on échange une dizaine contre dix unités.');
    expect(columnInstruction('subtraction', units)).toBe('Calcule 16 moins 7.');
    expect(columnExpression('subtraction', units)).toBe('16 − 7');
    expect(columnConsequence('subtraction', units)).toBe('Exact ! Il reste 9 unités.');
    expect(columnLead('subtraction', tens, engine)).toBe('Passons aux dizaines. Après l’échange, il reste 1 dizaine. C’est moins que 5 : on échange une centaine contre dix dizaines.');
    expect(columnCompletionPraise('subtraction', engine.steps)).toBe('Bravo ! Tu as compris comment échanger avant de soustraire.');
    expect(columnCompletionPraise('subtraction', buildSubtractionEngine(58, 23).steps)).toBe('Bravo ! Tu sais soustraire colonne par colonne.');
  });
  it('explains an exchange that passes through an empty column in 502 − 178', () => {
    const empty = buildSubtractionEngine(502, 178);
    expect(columnLead('subtraction', empty.steps[0], empty)).toBe('On commence par les unités, à droite. 2 est plus petit que 8, et il n’y a pas de dizaine à échanger. On échange d’abord une centaine, pour obtenir dix unités de plus.');
    expect(columnLead('subtraction', empty.steps[1], empty)).toBe('Passons aux dizaines. Après l’échange, il reste 9 dizaines.');
    expect(columnLead('subtraction', empty.steps[2], empty)).toBe('Passons aux centaines. Après l’échange, il reste 4 centaines.');
    const plain = buildSubtractionEngine(592, 178);
    expect(columnLead('subtraction', plain.steps[0], plain)).toBe('On commence par les unités, à droite. 2 est plus petit que 8 : on échange une dizaine contre dix unités.');
  });
  it('names a mistake only when the answer establishes it', () => {
    expect(columnRetryFeedback('subtraction', units, '1')).toBe('On retire toujours le chiffre du bas de celui du haut. Regarde le chiffre du haut après l’échange.');
    expect(columnRetryFeedback('subtraction', units, '23')).toBe('Regarde le signe : ici, on retire.');
    expect(columnRetryFeedback('subtraction', units, '8')).toBe('C’est un peu trop petit. Pars de 7 et compte jusqu’à 16.');
  });
});

describe('column dialogue never leaks the answer and validated feedback unlocks « Continuer »', () => {
  const cases: Array<['addition' | 'subtraction', number, number]> = [
    ['addition', 247, 185], ['addition', 758, 496], ['addition', 999, 1], ['addition', 40, 27],
    ['subtraction', 326, 157], ['subtraction', 502, 178], ['subtraction', 1000, 1], ['subtraction', 86, 42],
  ];
  it.each(cases)('%s %i and %i', (operation, left, right) => {
    const engine = operation === 'addition' ? buildAdditionEngine(left, right) : buildSubtractionEngine(left, right);
    engine.steps.forEach(step => {
      const before = `${columnLead(operation, step, engine)} ${columnInstruction(operation, step)} ${columnExpression(operation, step) ?? ''}`;
      const shown = [step.topDigit, step.bottomDigit, step.incoming, step.topDigit - 10];
      const answer = new RegExp(`(?<!\\d)${step.intermediate}(?!\\d)`);
      if (!shown.includes(step.intermediate)) expect(before).not.toMatch(answer);
      expect(isCorrectFeedback(columnConsequence(operation, step))).toBe(true);
      for (let guess = 0; guess <= 30; guess += 1) {
        if (guess === step.intermediate) continue;
        const feedback = columnRetryFeedback(operation, step, String(guess));
        expect(isCorrectFeedback(feedback)).toBe(false);
        if (!shown.includes(step.intermediate)) expect(feedback).not.toMatch(answer);
      }
    });
  });
});

describe('division feedback explains what was shared', () => {
  const engine = buildDivisionEngine(347, 6);
  it('states the product and what is left, from the engine step', () => {
    expect(divisionConsequence(engine.steps[1], 6)).toBe('Exact ! 5 fois 6, ça fait 30. Il reste 4, trop peu pour un groupe de plus.');
    expect(divisionConsequence(buildDivisionEngine(84, 7).steps[0], 7)).toBe('Exact ! 1 fois 7, ça fait 7. Il reste 1, trop peu pour un groupe de plus.');
    expect(divisionConsequence(buildDivisionEngine(84, 7).steps[1], 7)).toBe('Exact ! 2 fois 7, ça fait 14 : tout est partagé à ce rang.');
    expect(divisionConsequence(buildDivisionEngine(609, 3).steps[1], 3)).toBe('Exact ! 0 est plus petit que 3 : on ne peut faire aucun groupe à ce rang.');
  });
  it('always unlocks « Continuer »', () => {
    engine.steps.forEach(step => expect(isCorrectFeedback(divisionConsequence(step, 6))).toBe(true));
  });
});
