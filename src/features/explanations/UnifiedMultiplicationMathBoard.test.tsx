import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UnifiedMultiplicationMathBoard, type MultiplicationBoardEvent } from './UnifiedMultiplicationMathBoard';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';

function renderBoard(left: number, right: number, event: MultiplicationBoardEvent) {
  return renderToStaticMarkup(createElement(UnifiedMultiplicationMathBoard, {
    engine: buildMultiplicationEngine(left, right),
    event,
    expression: `${left} × ${right}`,
  }));
}

function rowMarkup(markup: string, testId: string) {
  const escaped = testId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return markup.match(new RegExp(`<div[^>]*data-testid="${escaped}"[^>]*>([\\s\\S]*?)</div>`))?.[1] ?? '';
}

describe('shared multiplication board rendering', () => {
  it.each([[23, 4, '3'], [47, 3, '7'], [126, 5, '6']] as const)(
    'highlights the actual units digit for %s × %s before the checkpoint answer',
    (left, right, expectedDigit) => {
      const markup = renderBoard(left, right, { kind: 'calculation', stepIndex: 0, revealCheckpointAnswer: false });
      const activeUnit = rowMarkup(markup, 'multiplicand-row').match(/<span[^>]*data-position="0"[^>]*data-active-digit="true"[^>]*>(\d)<\/span>/);
      expect(activeUnit?.[1]).toBe(expectedDigit);
      expect(rowMarkup(markup, 'multiplier-row')).toMatch(/data-position="0"[^>]*data-active-digit="true"/);
      expect(rowMarkup(markup, 'active-multiplication-calculation')).toContain('= ?');
      expect(rowMarkup(markup, 'active-multiplication-calculation')).not.toContain('= 12');
    },
  );

  it('shows an incoming carry at its active place and removes it once consumed', () => {
    const incoming = renderBoard(126, 5, { kind: 'calculation', stepIndex: 1, revealCheckpointAnswer: true });
    const incomingCell = rowMarkup(incoming, 'multiplication-carry-row').match(/<span[^>]*data-position="1"[^>]*data-carry-value="3"[^>]*data-carry-kind="incoming"[^>]*>3<\/span>/);
    expect(incomingCell).not.toBeNull();
    expect(incoming).toContain('data-intermediate="13"');

    const consumed = renderBoard(126, 5, { kind: 'calculation', stepIndex: 2, revealCheckpointAnswer: true });
    expect(rowMarkup(consumed, 'multiplication-carry-row')).not.toMatch(/data-position="1"[^>]*data-carry-value="3"/);
    expect(rowMarkup(consumed, 'multiplication-carry-row')).toMatch(/data-position="2"[^>]*data-carry-value="1"[^>]*data-carry-kind="incoming"/);
  });

  it('conceals the carry and place-value label when either is the pending answer', () => {
    const carryQuestion = renderBoard(126, 5, {
      kind: 'calculation', stepIndex: 1, revealCheckpointAnswer: false, concealIncomingCarry: true,
    });
    const carryCell = rowMarkup(carryQuestion, 'multiplication-carry-row').match(/<span[^>]*data-position="1"[^>]*>(.*?)<\/span>/)?.[1];
    expect(carryCell).toBe('');
    expect(carryQuestion).not.toContain('data-incoming-carry="3"');
    expect(rowMarkup(carryQuestion, 'active-multiplication-calculation')).toContain('+ ? = ?');

    const placeQuestion = renderBoard(126, 5, {
      kind: 'calculation', stepIndex: 1, revealCheckpointAnswer: false, concealActivePlaceValue: true,
    });
    expect(rowMarkup(placeQuestion, 'multiplicand-row')).toContain('aria-label="Chiffre actif : 2"');
    expect(rowMarkup(placeQuestion, 'multiplicand-row')).not.toContain('aria-label="Chiffre actif des dizaines');
  });

  it('renders zero digits, extended products, partial products and separate addition carries', () => {
    const zero = renderBoard(105, 4, { kind: 'complete' });
    expect(zero).toContain('105 × 4 = 420');
    expect(rowMarkup(zero, 'partial-product-0')).toMatch(/data-position="1"[^>]*>2<\/span>/);
    expect(rowMarkup(zero, 'partial-product-0')).toMatch(/data-position="2"[^>]*>4<\/span>/);
    expect(rowMarkup(zero, 'partial-product-0')).toMatch(/data-position="0"[^>]*>0<\/span>/);

    const multiRow = renderBoard(24, 13, { kind: 'sum', stepIndex: 1, revealCheckpointAnswer: true });
    expect(multiRow).toContain('data-testid="partial-product-0"');
    expect(multiRow).toContain('data-testid="partial-product-1"');
    expect(multiRow).toContain('data-testid="addition-carry-row"');
    expect(multiRow).toContain('data-carry-kind="addition"');
  });
});
