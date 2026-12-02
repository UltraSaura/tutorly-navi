import { describe, expect, it } from 'vitest';
import example from './fixtures/multiplication-33x4.chatgpt.json';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { getUnifiedTeachingArtifactEvent, multiplicationDigitEventRef, validateUnifiedTeachingArtifact, type UnifiedTeachingArtifact } from './unifiedTeachingArtifact';

const engine = buildMultiplicationEngine(33, 4);
const expression = '33 × 4';
const validArtifact = example as unknown as UnifiedTeachingArtifact;
const validate = (artifact: UnifiedTeachingArtifact) => validateUnifiedTeachingArtifact(artifact, engine, expression);

describe('externally authored unified teaching artifact', () => {
  it('accepts and preserves complete ChatGPT-authored content bound to the engine sequence', () => {
    expect(validate(validArtifact)).toEqual([]);
    expect(validArtifact.events.map((event) => event.eventRef)).toEqual([
      'intro',
      'multiplication:digit:row0:column0',
      'multiplication:digit:row0:column1',
      'complete',
    ]);
    expect(getUnifiedTeachingArtifactEvent(validArtifact, 'multiplication:digit:row0:column0')?.question).toBe('Combien font 3 × 4 ?');
    expect(validArtifact.metadata).toMatchObject({ countryCode: 'fr', curriculum: 'Cycle 3', curriculumVersion: 'MENE2504620A', schoolLevel: 'CM1', language: 'fr' });
  });

  it('rejects a different canonical operand or a reference outside the deterministic sequence', () => {
    expect(validate({ ...validArtifact, canonicalExample: { ...validArtifact.canonicalExample, left: 34 } })).toContain('canonical example does not match the deterministic engine');
    const unknownRef = { ...validArtifact, events: validArtifact.events.map((event, index) => index === 1 ? { ...event, eventRef: 'multiplication:digit:row4:column9' } : event) };
    expect(validate(unknownRef)).toContain('artifact does not cover the complete engine event sequence');
    expect(validate(unknownRef)).toContain('artifact references an unknown engine event');
  });

  it('rejects duplicate references, vague questions, incorrect digit narration and missing carry explanations', () => {
    const [intro, units, tens, complete] = validArtifact.events;
    expect(validate({ ...validArtifact, events: [...validArtifact.events, units] })).toContain('duplicate event reference');
    const vagueQuestion = { ...validArtifact, events: [intro, { ...units, question: 'Quel est le résultat de cette étape ?' }, tens, complete] };
    expect(validate(vagueQuestion)).toContain(`${multiplicationDigitEventRef(engine.digitSteps[0])}: checkpoint question is not tied to the active digits`);
    const wrongDigits = { ...validArtifact, events: [intro, { ...units, explanation: units.explanation.replace('3 × 4', '2 × 4') }, tens, complete] };
    expect(validate(wrongDigits)).toContain(`${multiplicationDigitEventRef(engine.digitSteps[0])}: explanation does not identify the active multiplication`);
    const missingCarry = { ...validArtifact, events: [intro, units, { ...tens, explanation: 'Dans la colonne des dizaines, calcule 4 × 3 + 1 = 13 et écris 3 dizaines.' }, complete] };
    expect(validate(missingCarry)).toContain(`${multiplicationDigitEventRef(engine.digitSteps[1])}: outgoing carry is not explained`);
  });

  it('requires an incoming multiplication carry to be added after multiplying the current digits', () => {
    const [intro, units, tens, complete] = validArtifact.events;
    const wrongOrder = { ...validArtifact, events: [intro, units, { ...tens, explanation: 'Ajoute d’abord la retenue à 3, puis multiplie par 4 pour obtenir 13.' }, complete] };
    expect(validate(wrongOrder)).toContain(`${multiplicationDigitEventRef(engine.digitSteps[1])}: incoming carry must be added after the digit multiplication`);
    expect(validate(validArtifact)).toEqual([]);
  });

  it('rejects unresolved values and a checkpoint answer disclosed before the student responds', () => {
    const [intro, units, tens, complete] = validArtifact.events;
    expect(validate({ ...validArtifact, events: [intro, { ...units, explanation: 'Je calcule undefined.' }, tens, complete] })).toContain(`${multiplicationDigitEventRef(engine.digitSteps[0])}: unresolved placeholder or invalid number`);
    expect(validate({ ...validArtifact, events: [intro, { ...units, hints: ['La réponse est 12.'] }, tens, complete] })).toContain(`${multiplicationDigitEventRef(engine.digitSteps[0])}: checkpoint answer is disclosed before a response`);
    expect(validate({ ...validArtifact, events: [intro, { ...units, explanation: units.explanation.replace('toute dizaine complète', 'reporte 1 dizaine') }, tens, complete] })).toContain(`${multiplicationDigitEventRef(engine.digitSteps[0])}: checkpoint answer is disclosed before a response`);
    expect(validate({ ...validArtifact, events: [intro, { ...units, explanation: units.explanation.replace('Place le chiffre des unités', 'Écris 2') }, tens, complete] })).toContain(`${multiplicationDigitEventRef(engine.digitSteps[0])}: checkpoint answer is disclosed before a response`);
    expect(validate({ ...validArtifact, events: [intro, { ...units, explanation: 'Je calcule NaN.' }, tens, complete] })).toContain(`${multiplicationDigitEventRef(engine.digitSteps[0])}: unresolved placeholder or invalid number`);
  });
});
