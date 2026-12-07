import { resolveAdaptiveTeachingPolicy } from './adaptiveTeachingPolicy';
import { fractionConceptSupport } from './adaptiveRationalPedagogy';
import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FractionStrip } from '@/features/explanation-v2/MathDemonstration';
import type { UnifiedExplainSessionProps } from '@/pages/dev/UnifiedExplainPrototypePage';
import authoredFractionJson from './fixtures/fraction-addition-3-4-plus-1-2.chatgpt.json';
import { buildFractionAdditionEngine, fractionExpression, gradeFractionAnswer, parseFractionAdditionExpression } from './unifiedFractionEngine';
import { validateUnifiedFractionTeachingArtifact, type UnifiedFractionTeachingArtifact } from './unifiedTeachingArtifact';

const authoredFraction = authoredFractionJson as unknown as UnifiedFractionTeachingArtifact;
const eventText = (artifact: UnifiedFractionTeachingArtifact, ref: string) => artifact.events.find(event => event.eventRef === ref);

export function isFractionExplainExpression(expression: string): boolean {
  return parseFractionAdditionExpression(expression) !== null;
}

function collisionWithOriginal(similar: string, originalText?: string) {
  if (!originalText) return false;
  const similarInput = parseFractionAdditionExpression(similar);
  const originalExpression = originalText.match(/\d+\s*\/\s*\d+\s*\+\s*\d+\s*\/\s*\d+/)?.[0];
  if (!similarInput || !originalExpression) return false;
  const originalInput = parseFractionAdditionExpression(originalExpression);
  if (!originalInput) return false;
  const similarEngine = buildFractionAdditionEngine(similarInput);
  const originalEngine = buildFractionAdditionEngine(originalInput);
  return fractionExpression(similarInput) === fractionExpression(originalInput)
    || similarEngine.total.numerator * originalEngine.total.denominator === originalEngine.total.numerator * similarEngine.total.denominator;
}

function explanationFor(artifact: UnifiedFractionTeachingArtifact, ref: string, language: 'fr' | 'en') {
  const authored = eventText(artifact, ref)?.explanation;
  if (language === artifact.metadata.language && authored) return authored;
  const messages: Record<string, string> = {
    'fraction:intro': 'We will add 3/4 and 1/2. Their parts are different sizes, so first we need equal-sized parts.',
    'fraction:equivalence': 'Split each half into two equal quarter parts. The shaded amount stays the same while the partition changes.',
    'fraction:addition': 'Both bars now use quarters. We can combine the three quarter parts and the two quarter parts.',
    'fraction:complete': 'Five quarters make 5/4, or one whole and one quarter. Replacing a half with two quarters kept the quantity unchanged.',
  };
  return messages[ref] ?? '';
}

function questionFor(artifact: UnifiedFractionTeachingArtifact, ref: string, language: 'fr' | 'en') {
  if (language === artifact.metadata.language) return eventText(artifact, ref)?.question ?? '';
  return ref === 'fraction:equivalence'
    ? 'How many quarters represent the shaded half?'
    : ref === 'fraction:addition' ? 'How many quarter parts are 3 + 2?' : '';
}

export function UnifiedFractionExplainSession({ initialExpression = '3/4 + 1/2', studentContext, originalHomeworkText, onRetryOriginal, authoredArtifact = authoredFraction }: UnifiedExplainSessionProps & { authoredArtifact?: UnifiedFractionTeachingArtifact }) {
  const language = studentContext?.language ?? 'fr';
  const activeArtifact = authoredArtifact;
  // Resolve the authored example before constructing the engine. Homework is used only
  // for collision protection; it never becomes the worked example by accident.
  const canonicalInput = {
    left: activeArtifact.canonicalExample.left,
    right: activeArtifact.canonicalExample.right,
    targetDenominator: activeArtifact.canonicalExample.targetDenominator,
  };
  const input = parseFractionAdditionExpression(activeArtifact.canonicalExample.expression);
  const artifactIssues = input ? validateUnifiedFractionTeachingArtifact(activeArtifact, canonicalInput) : ['unsupported fraction expression'];
  const contextMismatch = Boolean(studentContext && (
    studentContext.language !== activeArtifact.metadata.language
    || (studentContext.grade !== undefined && studentContext.grade.toUpperCase() !== activeArtifact.metadata.schoolLevel)
    || (studentContext.countryCode !== undefined && studentContext.countryCode.toLowerCase() !== activeArtifact.metadata.countryCode)
    || (studentContext.curriculum !== undefined && studentContext.curriculum !== activeArtifact.metadata.curriculum)
    || (studentContext.curriculumVersion !== undefined && studentContext.curriculumVersion !== activeArtifact.metadata.curriculumVersion)
    || (studentContext.objectiveId !== undefined && studentContext.objectiveId !== activeArtifact.metadata.objectiveId)
    || (studentContext.teachingMethod !== undefined && studentContext.teachingMethod !== activeArtifact.metadata.teachingMethod)
    || (studentContext.mathematicalConvention !== undefined && studentContext.mathematicalConvention !== activeArtifact.metadata.mathematicalConvention)
    || (studentContext.difficultyBand !== undefined && studentContext.difficultyBand !== activeArtifact.metadata.difficultyBand)
  ));
  const collision = collisionWithOriginal(activeArtifact.canonicalExample.expression, originalHomeworkText);
  const [eventIndex, setEventIndex] = useState(0);
  const [partitionPreview, setPartitionPreview] = useState(false);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [autoPlaying, setAutoPlaying] = useState(true);
  const [paused, setPaused] = useState(false);
  const engine = input ? buildFractionAdditionEngine(input) : null;
  const event = engine?.steps[eventIndex] ?? null;
  const ref = event?.ref ?? '';
  const artifactEvent = eventText(activeArtifact, ref);
  const checkpoint = event?.kind === 'equivalence' || event?.kind === 'addition';
  const expected = event?.kind === 'equivalence' ? event.equivalent.numerator
    : event?.kind === 'addition' ? event.total.numerator : null;
  const revealed = feedback?.startsWith('Correct') ?? false;
  const canAdvance = !checkpoint || revealed;
  const hints = artifactEvent?.hints ?? [];

  useEffect(() => {
    if (checkpoint) { setAutoPlaying(false); setPaused(true); }
  }, [eventIndex, checkpoint]);
  useEffect(() => {
    if (!engine || !autoPlaying || paused || checkpoint || event?.kind === 'complete') return undefined;
    const timer = window.setTimeout(() => setEventIndex(index => Math.min(engine.steps.length - 1, index + 1)), 1200);
    return () => window.clearTimeout(timer);
  }, [engine, autoPlaying, paused, checkpoint, event?.kind, eventIndex]);

  const submit = () => {
    if (expected === null) return;
    // Both checkpoint prompts ask for a count of parts (an integer); the denominator
    // is restored only in the complete event, where the student sees 5/4.
    const expectedDenominator = 1;
    if (gradeFractionAnswer(answer, { numerator: expected, denominator: expectedDenominator })) {
      setFeedback(language === 'fr' ? `Correct : ${expected}. On continue.` : `Correct: ${expected}. Let's continue.`);
      setPaused(false);
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    const numericAnswer = Number(answer.replace(',', '.'));
    const targeted = Number.isFinite(numericAnswer) && expected !== null
      ? numericAnswer < expected ? artifactEvent?.remediation?.tooLow : artifactEvent?.remediation?.tooHigh
      : undefined;
    setFeedback(targeted ?? artifactEvent?.remediation?.incorrect ?? (language === 'fr'
      ? 'Compare les parts de même taille et vérifie ton comptage.'
      : 'Compare equal-sized parts and check your count.'));
  };
  const moveTo = (next: number) => {
    if (!engine) return;
    setEventIndex(Math.max(0, Math.min(engine.steps.length - 1, next)));
    setAnswer(''); setFeedback(null); setHintLevel(0); setAttempts(0); setPartitionPreview(false); setPaused(false); setAutoPlaying(false);
  };
  const hint = () => setHintLevel(level => Math.min(hints.length, level + 1));

  if (!input || !engine || artifactIssues.length || collision || contextMismatch) {
    return <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="unified-fraction-unavailable">
      <h2 className="font-bold">{language === 'fr' ? 'Exemple de fractions indisponible' : 'Fraction example unavailable'}</h2>
      <p className="mt-2 text-sm">{collision
        ? language === 'fr' ? 'Cet exemple correspond au devoir original ou donne le même résultat. Aucun exemple sûr n’est disponible pour cette demande.' : 'This example matches the original homework or gives the same result. No safe example is available for this request.'
        : contextMismatch
          ? language === 'fr' ? 'Aucun exemple validé ne correspond à la langue, au niveau ou au programme de cet élève.' : 'No validated example matches this learner’s language, grade, or curriculum.'
          : language === 'fr' ? 'Cette forme de fraction n’est pas encore prise en charge par cet exemple pédagogique.' : 'This fraction form is not supported by this teaching example yet.'}</p>
      {onRetryOriginal && <Button className="mt-4" onClick={onRetryOriginal}>{language === 'fr' ? 'Retourner à mon exercice original' : 'Return to my original exercise'}</Button>}
    </section>;
  }

  const eqStage = event?.kind === 'equivalence';
  const additionStage = event?.kind === 'addition';
  const complete = event?.kind === 'complete';
  const rightBar = eqStage
    ? revealed || partitionPreview ? engine.rightEquivalent : engine.right
    : additionStage || complete ? engine.rightEquivalent : engine.right;
  const leftBar = additionStage || complete ? engine.leftEquivalent : engine.left;
  const totalBar = complete ? engine.total : null;
  const safeExpression = activeArtifact.canonicalExample.expression;

  return <main className="min-h-screen bg-[#F7F8FC] px-4 pb-24 pt-6 text-[#17213C] dark:bg-slate-950 dark:text-slate-100" data-testid="unified-fraction-explain">
    <div className="mx-auto max-w-5xl">
      <header className="mb-5"><p className="text-sm font-bold text-[#087F68]">Phase 6A · Stuwy Explain</p><h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Une seule explication, du calcul à l’essai</h1><p className="mt-2 text-sm leading-6 text-[#667085] dark:text-slate-300">{language === 'fr' ? 'Exemple pédagogique différent :' : 'Different teaching example:'} <strong>{safeExpression}</strong> · {studentContext?.grade ?? authoredFraction.metadata.schoolLevel}</p></header>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Exemple similaire · {authoredFraction.metadata.schoolLevel} · {language.toUpperCase()}</p><h2 className="mt-1 text-xl font-bold">{complete ? 'Méthode terminée' : eqStage ? 'Mettons les parts à la même taille' : additionStage ? 'Réunissons les parts égales' : 'Regardons les deux fractions'}</h2></div><span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">Étape {eventIndex} / {engine.steps.length - 1}</span></div>
        <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={engine.steps.length - 1} aria-valuenow={eventIndex}><div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${eventIndex / (engine.steps.length - 1) * 100}%` }} /></div>
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
          <div className="order-2 min-w-0 space-y-4 lg:order-1">
            <div className="rounded-xl border border-teal-100 bg-teal-50 p-4 dark:border-teal-900 dark:bg-teal-950/30"><p className="text-xs font-bold uppercase tracking-wide text-teal-800 dark:text-teal-200">{language === 'fr' ? 'Explication du professeur · contenu externe validé' : 'Teacher explanation · validated external content'}</p><p className="mt-2 text-base leading-7 text-slate-800 dark:text-slate-100" data-testid="unified-teacher-text" data-event-ref={ref}>{explanationFor(activeArtifact, ref, language)}</p>{language === 'fr' && (event?.kind === 'intro' || (checkpoint && attempts > 0 && !revealed)) && <p className="mt-2 text-sm" data-testid="adaptive-concept-support">{fractionConceptSupport('addition', resolveAdaptiveTeachingPolicy(studentContext ?? {}, attempts > 0 ? 'intensive' : 'guided').approach)}</p>}{artifactEvent?.visualAid && language === 'fr' && <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">{artifactEvent.visualAid.description}</p>}</div>
            {checkpoint && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30" data-testid="unified-checkpoint"><p className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">À toi</p><h3 className="mt-2 font-bold" data-testid="unified-checkpoint-question">{questionFor(activeArtifact, ref, language)}</h3><form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); submit(); }}><input aria-label={language === 'fr' ? 'Ta réponse' : 'Your answer'} inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-amber-300 bg-white px-3 text-slate-900" /><Button type="submit" disabled={!answer.trim()}>{language === 'fr' ? 'Valider' : 'Check'}</Button></form>{feedback && <p role="status" className={`mt-3 text-sm font-medium ${revealed ? 'text-emerald-700' : 'text-rose-700'}`} data-testid="unified-feedback">{feedback}</p>}<div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={hint} disabled={hintLevel >= hints.length}><Lightbulb className="mr-1 h-4 w-4" />Indice {hintLevel ? `(${hintLevel}/${hints.length})` : ''}</Button>{attempts >= 2 && !revealed && <span className="rounded-md bg-white px-3 py-2 text-sm text-slate-700 shadow-sm" data-testid="guided-demonstration">{language === 'fr' ? artifactEvent?.remediation?.afterRepeatedErrors : ''}</span>}</div>{hintLevel > 0 && <p className="mt-2 text-sm text-amber-900 dark:text-amber-100" data-testid="unified-hint">{hints[hintLevel - 1]}</p>}</div>}
            {complete && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30" data-testid="unified-complete"><div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-700" /><div><h3 className="font-bold">{language === 'fr' ? 'Méthode terminée' : 'Method complete'}</h3><p className="mt-1 text-sm leading-6">{language === 'fr' ? 'Tu peux maintenant retourner à ton exercice original et essayer seul.' : 'Return to your original exercise and try it independently.'}</p></div></div><Button className="mt-4 w-full" onClick={onRetryOriginal ?? (() => window.history.back())}>{language === 'fr' ? 'Retourner à mon exercice original' : 'Return to my original exercise'}</Button></div>}
          </div>
          <div className="order-1 min-w-0 lg:order-2"><div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner dark:border-sky-900 dark:bg-sky-950/30" data-testid="unified-fraction-board"><div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200"><span>{eqStage ? 'Parts équivalentes' : additionStage ? 'Parts de même taille' : complete ? 'Somme des fractions' : 'Représentation des fractions'}</span><span>{safeExpression}</span></div><div className="mx-auto max-w-sm space-y-4 rounded-xl bg-white px-3 py-5 shadow-sm dark:bg-slate-950 sm:px-5"><FractionStrip n={leftBar.numerator} d={leftBar.denominator} label={language === 'fr' ? 'Première barre' : 'First bar'} showFractionLabel={false} /><div data-testid="fraction-second-bar" data-numerator={rightBar.numerator} data-denominator={rightBar.denominator}><FractionStrip n={rightBar.numerator} d={rightBar.denominator} label={language === 'fr' ? 'Deuxième barre' : 'Second bar'} showFractionLabel={false} /></div>{eqStage && !revealed && engine.right.denominator !== engine.rightEquivalent.denominator && <div className="space-y-2"><Button type="button" variant="outline" className="w-full whitespace-normal h-auto min-h-11" aria-pressed={partitionPreview} data-testid="fraction-partition-toggle" onClick={() => setPartitionPreview(value => !value)}>{language === 'fr' ? partitionPreview ? 'Revenir au découpage initial' : 'Redécouper en parts de même taille' : partitionPreview ? 'Return to original partition' : 'Split into equal-sized parts'}</Button>{partitionPreview && <p className="text-sm" role="status">{language === 'fr' ? 'La quantité coloriée reste identique. Compte maintenant les nouvelles parts coloriées et réponds à la question.' : 'The shaded quantity has not changed. Count the new shaded parts and answer the question.'}</p>}</div>}{totalBar && <FractionStrip n={totalBar.numerator} d={totalBar.denominator} label={language === 'fr' ? 'Total' : 'Total'} />}</div></div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Contrôles de l’explication"><Button type="button" variant="outline" size="sm" onClick={() => moveTo(0)}><RotateCcw className="mr-1 h-4 w-4" />Rejouer</Button><Button type="button" variant="outline" size="sm" disabled={eventIndex === 0} onClick={() => moveTo(eventIndex - 1)}><ChevronLeft className="mr-1 h-4 w-4" />Précédent</Button><Button type="button" variant="outline" size="sm" onClick={() => { setAutoPlaying(value => !value); setPaused(false); }}>{autoPlaying ? <Pause className="mr-1 h-4 w-4" /> : <Play className="mr-1 h-4 w-4" />}{autoPlaying ? 'Arrêter la lecture' : 'Lecture automatique'}</Button><Button type="button" variant="outline" size="sm" onClick={() => setPaused(value => !value)}>{paused ? <Play className="mr-1 h-4 w-4" /> : <Pause className="mr-1 h-4 w-4" />}{paused ? 'Reprendre' : 'Pause'}</Button><Button type="button" size="sm" disabled={!canAdvance || eventIndex === engine.steps.length - 1} onClick={() => moveTo(eventIndex + 1)}>Suivant<ChevronRight className="ml-1 h-4 w-4" /></Button></div>
          </div>
        </div>
      </section>
    </div>
  </main>;
}
