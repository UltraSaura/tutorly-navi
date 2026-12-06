import { describe, expect, it } from 'vitest';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import {
  buildMultiplicationCheckpoints,
  buildConditionalMultiplicationCheckpoints,
  buildConditionalSumCheckpoints,
  checkpointFeedback,
  classifyMultiplicationResponse,
  chooseInitialMultiplicationAssistance,
  chooseMultiplicationTransfer,
  decreaseMultiplicationAssistance,
  increaseMultiplicationAssistance,
} from './multiplicationCheckpointEngine';

describe('adaptive multiplication checkpoints', () => {
  it('uses a conservative guided default unless mastery and independent evidence agree', () => {
    expect(chooseInitialMultiplicationAssistance({ evidenceAvailable: false, unresolvedRecent: false, recentIncorrect: 0, recentHints: 0, independentEvidence: true, transferEvidence: true })).toBe('guided');
    expect(chooseInitialMultiplicationAssistance({ evidenceAvailable: true, masteryStatus: 'mastered', masteryPercent: 90, unresolvedRecent: false, recentIncorrect: 0, recentHints: 0, independentEvidence: true, transferEvidence: false })).toBe('independent');
    expect(chooseInitialMultiplicationAssistance({ evidenceAvailable: true, masteryStatus: 'mastered', masteryPercent: 90, recentIncorrect: 2, recentHints: 2, unresolvedRecent: true, independentEvidence: true, transferEvidence: true })).toBe('intensive');
  });

  it('classifies hinted, corrected and demonstrated answers as assisted', () => {
    expect(classifyMultiplicationResponse({ previousIncorrectAttempts: 0, hintsUsed: 0, demonstrationViewed: false })).toEqual({ eventKind: 'independent_success', evidenceClass: 'independent' });
    expect(classifyMultiplicationResponse({ previousIncorrectAttempts: 1, hintsUsed: 0, demonstrationViewed: false })).toEqual({ eventKind: 'assisted_success', evidenceClass: 'assisted' });
    expect(classifyMultiplicationResponse({ previousIncorrectAttempts: 0, hintsUsed: 1, demonstrationViewed: false })).toEqual({ eventKind: 'assisted_success', evidenceClass: 'assisted' });
    expect(classifyMultiplicationResponse({ previousIncorrectAttempts: 0, hintsUsed: 0, demonstrationViewed: true })).toEqual({ eventKind: 'assisted_success', evidenceClass: 'assisted' });
  });

  it('offers increasing and decreasing support without permanent classification', () => {
    expect(increaseMultiplicationAssistance('independent')).toBe('guided');
    expect(increaseMultiplicationAssistance('guided')).toBe('intensive');
    expect(decreaseMultiplicationAssistance('intensive')).toBe('guided');
    expect(decreaseMultiplicationAssistance('guided')).toBe('independent');
  });

  it('keeps the authored first question and derives each guided column check from actual carry events', () => {
    const engine = buildMultiplicationEngine(126, 5);
    const guided = buildMultiplicationCheckpoints(engine, 'guided');
    const calculations = guided.filter(item => item.eventKind === 'calculation' && item.kind !== 'decision');
    // The first carry is the learner's own decision, so its column asks for the product and the sum separately.
    expect(calculations.map(item => item.question)).toEqual([
      'Combien font 6 × 5 ?',
      'Multiplie 2 par 5.',
      'Ajoute 3 à 10.',
      'Au rang des centaines, combien font 1 × 5 + 1 de retenue ?',
    ]);
    expect(calculations.map(item => item.expectedAnswer)).toEqual(['30', '10', '13', '6']);
    expect([...new Set(guided.map(item => item.eventRef))]).toEqual([
      'multiplication:digit:row0:column0',
      'multiplication:digit:row0:column1',
      'multiplication:digit:row0:column2',
    ]);
    expect(guided.some(item => item.eventKind === 'sum')).toBe(false);
  });

  it('keeps intensive primary work concise and exposes optional diagnostics only on request', () => {
    const engine = buildMultiplicationEngine(24, 13);
    const checks = buildMultiplicationCheckpoints(engine, 'intensive');
    expect(checks.every(check => check.role === 'primary')).toBe(true);
    expect(checks.every(check => check.id.includes(check.eventRef) && check.expectedAnswer.length > 0 && check.hints.length === 3)).toBe(true);
    const digitDiagnostics = engine.digitSteps.flatMap((_, index) => buildConditionalMultiplicationCheckpoints(engine, index));
    const sumDiagnostics = engine.additionSteps.flatMap((_, index) => buildConditionalSumCheckpoints(engine, index));
    const targets = new Set([...digitDiagnostics, ...sumDiagnostics, ...checks].map(item => item.target));
    for (const target of ['multiplication-fact', 'incoming-carry', 'intermediate', 'written-digit', 'outgoing-carry', 'place-value', 'partial-product', 'addition-total', 'addition-digit', 'addition-carry']) {
      expect(targets.has(target as never), `missing target ${target}`).toBe(true);
    }
    // Support decides how many steps the learner is asked to choose and calculate.
    expect(buildMultiplicationCheckpoints(buildMultiplicationEngine(126, 5), 'intensive'))
      .toHaveLength(13);
    expect(buildMultiplicationCheckpoints(buildMultiplicationEngine(126, 5), 'guided'))
      .toHaveLength(6);
    expect(buildMultiplicationCheckpoints(buildMultiplicationEngine(126, 5), 'independent'))
      .toHaveLength(1);
    expect(digitDiagnostics.find(item => item.target === 'incoming-carry')?.expectedAnswer).toBe('1');
    expect(sumDiagnostics.some(item => item.target === 'addition-digit')).toBe(true);
  });

  it('gives error-specific feedback for forgotten carries and writing the full intermediate', () => {
    const step = buildMultiplicationEngine(126, 5).digitSteps[1];
    const intermediate = buildConditionalMultiplicationCheckpoints(buildMultiplicationEngine(126, 5), 1).find(item => item.target === 'intermediate')!;
    const written = buildConditionalMultiplicationCheckpoints(buildMultiplicationEngine(126, 5), 1).find(item => item.target === 'written-digit')!;
    expect(step.intermediate).toBe(13);
    expect(checkpointFeedback(intermediate, '10')).toContain('manque la retenue 3');
    expect(checkpointFeedback(written, '13')).toContain('chiffre des unités');
  });

  it.each([
    [23, 4, '44 × 9'],
    [47, 3, '45 × 3'],
    [126, 5, '44 × 9'],
  ])('selects a deterministic transfer that avoids the teaching and homework expression/result for %s × %s', (left, right, homework) => {
    const source = buildMultiplicationEngine(left, right);
    const transfer = chooseMultiplicationTransfer(source, homework);
    expect(transfer).not.toBeNull();
    if (transfer) {
      expect(transfer.expression).not.toBe(`${left} × ${right}`);
      expect(transfer.result).not.toBe(source.product);
      expect(transfer.expression).not.toBe(homework);
      const originalMatch = homework.match(/(\d+) × (\d+)/)!;
      expect(transfer.result).not.toBe(Number(originalMatch[1]) * Number(originalMatch[2]));
      expect(transfer.result).toBe(transfer.left * transfer.right);
    }
  });

  it('derives every calculation and carry target from the engine, including zero and shifted partial products', () => {
    const engine = buildMultiplicationEngine(206, 14);
    const checkpoints = engine.digitSteps.flatMap((_, index) => buildConditionalMultiplicationCheckpoints(engine, index));
    const primaryCheckpoints = buildMultiplicationCheckpoints(engine, 'intensive');
    for (const step of engine.digitSteps) {
      const sameEvent = checkpoints.filter(item => item.eventRef.endsWith(`row${step.row}:column${step.multiplicandColumn}`));
      const intermediate = sameEvent.find(item => item.target === 'intermediate');
      const written = sameEvent.find(item => item.target === 'written-digit');
      const place = sameEvent.find(item => item.target === 'place-value');
      expect(intermediate?.expectedAnswer).toBe(String(step.intermediate));
      expect(written?.expectedAnswer).toBe(String(step.writtenDigit));
      expect(place?.expectedAnswer).toBe(['unités', 'dizaines', 'centaines', 'milliers', 'dizaines de milliers'][step.resultPosition] ?? `rang ${step.resultPosition + 1}`);
      if (step.incomingCarry > 0) {
        expect(sameEvent.find(item => item.target === 'multiplication-fact')?.expectedAnswer).toBe(String(step.multiplicandDigit * step.multiplierDigit));
        expect(sameEvent.find(item => item.target === 'incoming-carry')?.expectedAnswer).toBe(String(step.incomingCarry));
      }
      if (step.outgoingCarry > 0) expect(sameEvent.find(item => item.target === 'outgoing-carry')?.expectedAnswer).toBe(String(step.outgoingCarry));
    }
    const zeroEngine = buildMultiplicationEngine(105, 0);
    expect(buildMultiplicationCheckpoints(zeroEngine, 'guided').filter(item => item.eventKind === 'calculation').map(item => item.expectedAnswer)).toContain('0');
    const shifted = checkpoints.find(item => item.target === 'partial-product' && item.digitStep?.row === 1);
    expect(shifted?.expectedAnswer).toBe('2060');
    expect(primaryCheckpoints.filter(item => item.role === 'primary').length).toBeLessThan(checkpoints.length);
  });

  it('only asks addition questions for genuinely separate partial-product rows', () => {
    expect(buildMultiplicationCheckpoints(buildMultiplicationEngine(126, 5), 'guided').some(item => item.eventKind === 'sum')).toBe(false);
    expect(buildMultiplicationCheckpoints(buildMultiplicationEngine(24, 13), 'guided').some(item => item.eventKind === 'sum')).toBe(true);
    const multiRow = buildMultiplicationCheckpoints(buildMultiplicationEngine(24, 13), 'intensive').filter(item => item.eventKind === 'sum');
    expect(multiRow.every(item => item.expectedAnswer.length > 0 && item.eventRef.startsWith('multiplication:sum:column'))).toBe(true);
  });

  it('normalizes leading zeros and leaves text answers accent-insensitive', async () => {
    const { normalizeCheckpointAnswer } = await import('./multiplicationCheckpointEngine');
    expect(normalizeCheckpointAnswer(' 003 ')).toBe('3');
    expect(normalizeCheckpointAnswer('dizaines')).toBe('dizaines');
  });
});
