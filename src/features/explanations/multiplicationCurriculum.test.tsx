import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildMultiplicationEngine } from '@/utils/unifiedMultiplicationEngine';
import { resolveMultiplicationMethod } from './adaptiveTeachingPolicy';
import { buildMultiplicationCheckpoints, checkpointFeedback } from './multiplicationCheckpointEngine';
import { hasGroupBasedMultiplicationCopy, multiplicationConceptIntro, multiplicationRemediation, originalMultiplicationFeedback, suggestMultiplicationRemediation } from './multiplicationPedagogy';
import { UnifiedMultiplicationMathBoard } from './UnifiedMultiplicationMathBoard';
import { MultiplicationVisualAssistance } from './MultiplicationVisualAssistance';

const cm2 = { countryCode: 'FR', grade: 'CM2', language: 'fr' };
const linked = { ...cm2, curriculum: 'Cycle 3', curriculumVersion: 'edition', topicId: 'topic', objectiveId: 'objective' };
const engine = buildMultiplicationEngine(33, 6);
describe('multiplication method and curriculum', () => {
  it('uses tables for CM2 and avoids inferring mastery from grade', () => {
    expect(resolveMultiplicationMethod(cm2)).toBe('tables');
    expect(resolveMultiplicationMethod({ countryCode: 'FR', grade: 'CP' })).toBe('groups');
    expect(resolveMultiplicationMethod({ countryCode: 'CA', grade: 'CM2' })).toBe('tables');
    expect(multiplicationConceptIntro(33, 6, 'CM2', 'intensive', cm2)).toContain('tables de multiplication');
  });
  it('honors linked objectives and ignores unlinked objective text', () => {
    expect(resolveMultiplicationMethod({ ...linked, learningObjective: 'Comprendre la multiplication comme addition réitérée' })).toBe('groups');
    expect(resolveMultiplicationMethod({ ...linked, learningObjective: 'Poser une multiplication', teachingMethod: 'place-value-column' })).toBe('tables');
    expect(resolveMultiplicationMethod({ ...cm2, learningObjective: 'Addition répétée' })).toBe('tables');
  });
  it('detects conflicting authored group prompts without changing stored artifacts', () => {
    expect(hasGroupBasedMultiplicationCopy({ hints: ['Imagine 4 groupes de 3.'] })).toBe(true);
    expect(hasGroupBasedMultiplicationCopy({ hints: ['Additionne 3 + 3 + 3.'] })).toBe(true);
    expect(hasGroupBasedMultiplicationCopy({ hints: ['Utilise la table de 3.'] })).toBe(false);
  });
  it('keeps CM2 hints, correction and optional assistance on multiplication facts', () => {
    const checkpoint = buildMultiplicationCheckpoints(engine, 'guided', { method: 'tables' }).find(c => c.target === 'intermediate')!;
    expect(checkpoint.hints.join(' ')).toContain('tables de multiplication');
    expect(checkpointFeedback(checkpoint, '9', true)).toContain('tables de multiplication');
    expect(multiplicationRemediation(checkpoint, '9', true)).toContain('tables de multiplication');
    expect(suggestMultiplicationRemediation(checkpoint, '9', true)).toBe('table');
    expect(originalMultiplicationFeedback('33 × 6', '39', true)).toContain('tables');
    expect(originalMultiplicationFeedback('33 × 6', '39', true)).not.toContain('198');
    const board = renderToStaticMarkup(<UnifiedMultiplicationMathBoard engine={engine} event={{ kind: 'intro' }} expression="33 × 6" method="tables" />);
    expect(board).toContain('multiplication-table-intro');
    expect(board).not.toContain('multiplication-concept-group');
    const help = renderToStaticMarkup(<MultiplicationVisualAssistance step={engine.digitSteps[0]} checkpoint={checkpoint} useTables onInteraction={() => {}} onResolved={() => {}} onClose={() => {}} />);
    expect(help).toContain('Utiliser les tables');
    expect(help).not.toContain('Voir les groupes égaux');
  });
});
