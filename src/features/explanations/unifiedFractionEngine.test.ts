import { describe, expect, it } from 'vitest';
import fixture from './fixtures/fraction-addition-3-4-plus-1-2.chatgpt.json';
import {
  buildFractionAdditionEngine,
  gradeFractionAnswer,
  parseFractionAdditionExpression,
} from './unifiedFractionEngine';
import { validateUnifiedFractionTeachingArtifact, type UnifiedFractionTeachingArtifact } from './unifiedTeachingArtifact';

const artifact = fixture as unknown as UnifiedFractionTeachingArtifact;

describe('Phase 6A deterministic fraction example', () => {
  it('builds exact equivalent fractions and sum from the selected authored example', () => {
    const parsed = parseFractionAdditionExpression(artifact.canonicalExample.expression);
    expect(parsed).not.toBeNull();
    const engine = buildFractionAdditionEngine(parsed!);
    expect(engine.leftEquivalent).toEqual({ numerator: 3, denominator: 4 });
    expect(engine.rightEquivalent).toEqual({ numerator: 2, denominator: 4 });
    expect(engine.total).toEqual({ numerator: 5, denominator: 4 });
    expect(engine.resultExpression).toBe('5/4');
    expect(gradeFractionAnswer('2/4', { numerator: 2, denominator: 4 })).toBe(true);
    expect(gradeFractionAnswer('2', { numerator: 2, denominator: 1 })).toBe(true);
    expect(gradeFractionAnswer('5', { numerator: 5, denominator: 1 })).toBe(true);
    expect(gradeFractionAnswer('5/4', engine.total)).toBe(true);
    expect(gradeFractionAnswer('4/4', engine.total)).toBe(false);
  });

  it('validates the authored v2 event sequence against the deterministic engine', () => {
    expect(validateUnifiedFractionTeachingArtifact(artifact)).toEqual([]);
    const invalid = structuredClone(artifact);
    invalid.events.find(event => event.eventRef === 'fraction:complete')!.explanation = 'Le résultat est 6/4.';
    expect(validateUnifiedFractionTeachingArtifact(invalid)).toContain('fraction:complete: explanation is not bound to the deterministic fraction values');
  });

  it('rejects checkpoint answer leakage and unsupported denominators', () => {
    const leaking = structuredClone(artifact);
    leaking.events.find(event => event.eventRef === 'fraction:equivalence')!.explanation += ' La réponse est 2/4.';
    expect(validateUnifiedFractionTeachingArtifact(leaking)).toContain('fraction equivalence checkpoint answer is disclosed before a response');
    expect(parseFractionAdditionExpression('1/7 + 1/5')).toBeNull();
    expect(parseFractionAdditionExpression('1/0 + 1/2')).toBeNull();
  });

  it('returns validation errors for malformed artifacts instead of throwing', () => {
    expect(validateUnifiedFractionTeachingArtifact(null as unknown as UnifiedFractionTeachingArtifact)).toContain('invalid versioned fraction artifact');
    const malformed = structuredClone(artifact) as unknown as { events: unknown[] };
    malformed.events[1] = null;
    expect(validateUnifiedFractionTeachingArtifact(malformed as unknown as UnifiedFractionTeachingArtifact)).toContain('fraction artifact contains a malformed event');
  });
});
