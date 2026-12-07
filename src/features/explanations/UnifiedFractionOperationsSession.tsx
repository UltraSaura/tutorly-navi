import { resolveAdaptiveTeachingPolicy } from './adaptiveTeachingPolicy';
import { fractionPartitionPreview } from './fractionPartitionPreview';
import { fractionConceptSupport } from './adaptiveRationalPedagogy';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FractionStrip } from '@/features/explanation-v2/MathDemonstration';
import type { UnifiedExplainSessionProps } from '@/pages/dev/UnifiedExplainPrototypePage';
import { buildUnifiedFractionTask, gradeUnifiedFractionAnswer, parseUnifiedFractionExpression } from './unifiedFractionOperations';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';
import fractionSubtractionArtifact from './fixtures/fraction-subtraction-3-4-minus-1-4-v4.chatgpt.json';
import { retrieveApprovedUnifiedAdvancedFractionTeachingArtifact, validateImportedUnifiedTeachingArtifact } from './unifiedTeachingArtifactLibrary';
import type { UnifiedAdvancedFractionTeachingArtifact } from './unifiedTeachingArtifact';

const localFractionFixture = fractionSubtractionArtifact as unknown as UnifiedAdvancedFractionTeachingArtifact;
const localFixtureIsValid = validateImportedUnifiedTeachingArtifact(localFractionFixture).issues.length === 0;

export function UnifiedFractionOperationsSession({
  initialExpression = '', studentContext, originalHomeworkText, onRetryOriginal,
}: UnifiedExplainSessionProps) {
  const originalExpression = originalHomeworkText ? extractExpressionFromText(originalHomeworkText) : null;
  const learnerId = studentContext?.learnerId;
  const hasStudentContext = Boolean(studentContext);
  const language = studentContext?.language;
  const topicId = studentContext?.topicId;
  const objectiveId = studentContext?.objectiveId;
  const lookupExpression = originalExpression ?? initialExpression;
  const lookupKey = [learnerId, lookupExpression, language, topicId, objectiveId].join('|');
  const [resolution, setResolution] = useState<{ key: string; artifact: UnifiedAdvancedFractionTeachingArtifact | null } | null>(null);
  useEffect(() => {
    let active = true;
    if (!hasStudentContext) { setResolution({ key: lookupKey, artifact: null }); return () => { active = false; }; }
    if (!originalExpression || !learnerId || !topicId) {
      setResolution({ key: lookupKey, artifact: null }); return () => { active = false; };
    }
    setResolution(null);
    void retrieveApprovedUnifiedAdvancedFractionTeachingArtifact({
      learnerId, originalExpression, language: language === 'en' ? 'en' : 'fr',
      topicId, objectiveId,
    }).then(hit => { if (active) setResolution({ key: lookupKey, artifact: hit?.artifact ?? null }); })
      .catch(() => { if (active) setResolution({ key: lookupKey, artifact: null }); });
    return () => { active = false; };
  }, [lookupKey, hasStudentContext, learnerId, language, topicId, objectiveId, originalExpression]);
  const resolvedArtifact = hasStudentContext && resolution?.key === lookupKey ? resolution.artifact : null;
  const authored = resolvedArtifact ?? (!hasStudentContext && localFixtureIsValid && localFractionFixture.canonicalExample.expression === initialExpression ? localFractionFixture : null);
  const activeExpression = authored?.canonicalExample.expression ?? initialExpression;
  const { parsed, task, failure } = useMemo(() => {
    const source = (authored && parseUnifiedFractionExpression(authored.canonicalExample.expression))
      || parseUnifiedFractionExpression(activeExpression);
    try { return { parsed: source, task: source ? buildUnifiedFractionTask(source) : null, failure: '' }; }
    catch (error) { return { parsed: source, task: null, failure: error instanceof Error ? error.message : 'invalid_fraction_task' }; }
  }, [authored, activeExpression]);

  const original = parseUnifiedFractionExpression(originalExpression ?? '');
  let originalResult = '';
  try { if (original) originalResult = buildUnifiedFractionTask(original).result; } catch { /* Unknown original tasks are not treated as collisions. */ }
  const collision = Boolean(task && (
    task.expression.replace(/\s/g, '') === originalExpression?.replace(/\s/g, '')
    || originalResult === task.result
  ));

  const [index, setIndex] = useState(0);
  const [partitionKey, setPartitionKey] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [hintLevel, setHintLevel] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [auto, setAuto] = useState(true);
  const [paused, setPaused] = useState(false);
  const step = task?.steps[index];
  const event = authored?.events.find(item => item.eventRef === step?.ref);
  const checkpoint = Boolean(step?.expectedAnswer);
  const correct = feedback.startsWith('Correct');
  const complete = index === (task?.steps.length ?? 1) - 1;

  useEffect(() => {
    if (checkpoint) { setAuto(false); setPaused(true); }
  }, [index, checkpoint]);
  useEffect(() => {
    if (!task || !auto || paused || checkpoint || complete) return undefined;
    const timer = window.setTimeout(() => setIndex(current => Math.min(task!.steps.length - 1, current + 1)), 1200);
    return () => window.clearTimeout(timer);
  }, [auto, paused, checkpoint, complete, index, task]);

  const move = (next: number) => {
    setIndex(Math.max(0, Math.min((task?.steps.length ?? 1) - 1, next)));
    setAnswer(''); setFeedback(''); setHintLevel(0); setAttempts(0); setPartitionKey(null); setPaused(false); setAuto(false);
  };
  const submit = () => {
    if (!task || !step) return;
    if (gradeUnifiedFractionAnswer(answer, task)) {
      setFeedback(`Correct : ${answer.trim()}. La fraction reste une valeur exacte.`); setPaused(false);
    } else {
      setAttempts(current => current + 1);
      setFeedback(event?.remediation?.incorrect ?? step.feedback);
    }
  };

  if (studentContext && (!resolution || resolution.key !== lookupKey)) return <section className="rounded-2xl border border-slate-200 bg-white p-5" role="status">Recherche d’un exemple de fractions approuvé…</section>;
  if (!task || collision || (studentContext && !authored)) {
    const french = studentContext?.language === 'fr';
    return <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="unified-fraction-advanced-unavailable">
      <h2 className="font-bold">{studentContext ? (french ? 'Aucun exemple de fractions approuvé ne correspond à cet élève.' : 'No approved fraction example is available for this learner.') : 'Exemple de fractions indisponible'}</h2>
      <p className="mt-2 text-sm">{collision
        ? 'L’exemple correspond au devoir original ou donne le même résultat. Aucun exemple sûr n’est disponible.'
        : studentContext
          ? (french ? 'Cette démonstration locale reste désactivée pour les élèves tant qu’un artefact approuvé et lié à leur objectif de curriculum n’est pas disponible.' : 'This local demonstration stays unavailable to students until an approved artifact matches their curriculum objective.')
          : `Cette forme n’est pas prise en charge : ${failure || initialExpression}`}</p>
      {onRetryOriginal && <Button className="mt-3" onClick={onRetryOriginal}>{french ? 'Retourner à l’exercice original' : 'Return to the original exercise'}</Button>}
    </section>;
  }

  const values = parsed!.values;
  const twoFractions = ['multiplication', 'division', 'subtraction', 'comparison'].includes(parsed!.operation);
  const numerator = (indexInExpression: number) => parsed!.operation === 'mixed-to-improper' && indexInExpression === 0
    ? values[0] * values[2] + values[1] : values[indexInExpression * 2] ?? 0;
  const denominator = (indexInExpression: number) => Math.max(1,
    parsed!.operation === 'mixed-to-improper' && indexInExpression === 0 ? values[2] : values[indexInExpression * 2 + 1] ?? 1);
  const revealed = complete || (correct && step?.expectedAnswer === task.result);
  const authoredHints = event?.hints ?? step.hints;
  const partition = checkpoint && !correct ? fractionPartitionPreview(task) : null;
  const previewKey = `${lookupKey}:${task.expression}:${index}`;
  const partitionActive = Boolean(partition && partitionKey === previewKey);
  const displayedParts = partitionActive ? partition : null;

  return <main className="min-h-screen bg-[#F7F8FC] px-4 pb-24 pt-6 text-[#17213C] dark:bg-slate-950 dark:text-slate-100" data-testid="unified-fraction-operations">
    <div className="mx-auto max-w-5xl">
      <header className="mb-5"><p className="text-sm font-bold text-[#087F68]">Stuwy Explain · Fractions</p><h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Une seule explication, du calcul à l’essai</h1><p className="mt-2 text-sm">Exemple pédagogique différent : <strong>{task.expression}</strong></p></header>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">{complete ? 'Méthode terminée' : index === 0 ? 'Comprenons les parts' : 'À toi de raisonner'}</h2><span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800">Étape {index} / {task.steps.length - 1}</span></div>
        <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-teal-500 transition-all" style={{ width: `${index / (task.steps.length - 1) * 100}%` }} /></div>
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
          <div className="order-2 min-w-0 space-y-4 lg:order-1">
            <div className="rounded-xl border border-teal-100 bg-teal-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-teal-800">{authored ? 'Explication du professeur · contenu externe validé' : 'Explication déterministe · objectif curriculum à confirmer'}</p><p className="mt-2 text-base leading-7" data-testid="unified-teacher-text" data-event-ref={step.ref}>{event?.explanation ?? step.explanation}</p>{language !== 'en' && (index === 0 || (checkpoint && attempts > 0 && !correct)) && <p className="mt-2 text-sm" data-testid="adaptive-concept-support">{fractionConceptSupport(task.operation, resolveAdaptiveTeachingPolicy(studentContext ?? {}, attempts > 0 ? 'intensive' : 'guided').approach)}</p>}{event?.visualAid && <p className="mt-2 text-sm">{event.visualAid.description}</p>}</div>
            {checkpoint && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4" data-testid="unified-checkpoint"><p className="text-xs font-bold uppercase tracking-wide text-amber-800">À toi</p><h3 className="mt-2 font-bold" data-testid="unified-checkpoint-question">{event?.question ?? step.question}</h3><form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); submit(); }}><input aria-label="Ta réponse" inputMode="text" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border bg-white px-3 text-slate-900" /><Button type="submit" disabled={!answer.trim()}>Valider</Button></form>
              {feedback && <p role="status" className={`mt-3 text-sm font-medium ${correct ? 'text-emerald-700' : 'text-rose-700'}`} data-testid="unified-feedback">{feedback}</p>}
              <Button className="mt-3" size="sm" variant="outline" disabled={hintLevel >= authoredHints.length} onClick={() => setHintLevel(current => Math.min(authoredHints.length, current + 1))}><Lightbulb className="mr-1 h-4 w-4" />Indice {hintLevel ? `(${hintLevel}/${authoredHints.length})` : ''}</Button>
              {hintLevel > 0 && <p className="mt-2 text-sm" data-testid="unified-hint">{authoredHints[hintLevel - 1]}</p>}
              {attempts >= 2 && <p className="mt-2 rounded bg-white p-3 text-sm" data-testid="guided-demonstration">{event?.remediation?.afterRepeatedErrors ?? event?.remediation?.incorrect ?? step.demonstration}</p>}
            </div>}
            {complete && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4" data-testid="unified-complete"><div className="flex items-start gap-2"><CheckCircle2 className="h-5 w-5 text-emerald-700" /><div><h3 className="font-bold">Méthode terminée</h3><p className="mt-1 text-sm">Retourne à ton exercice original et essaie seul.</p></div></div><Button className="mt-4 w-full" onClick={onRetryOriginal ?? (() => window.history.back())}>Retourner à l’exercice original</Button></div>}
          </div>
          <div className="order-1 min-w-0 lg:order-2"><div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner"><div className="mb-3 text-center text-sm font-semibold text-sky-800">Représentation en parts égales · {task.expression}</div><div className="grid gap-4 sm:grid-cols-2">{twoFractions ? values.length >= 4 && [0, 1].map(item => <FractionStrip key={item} n={displayedParts?.[item]?.n ?? numerator(item)} d={displayedParts?.[item]?.d ?? denominator(item)} label={item ? 'Deuxième fraction' : 'Première fraction'} />) : <FractionStrip n={displayedParts?.[0]?.n ?? numerator(0)} d={displayedParts?.[0]?.d ?? denominator(0)} label="Fraction représentée" />}{revealed && <p className="col-span-full rounded-lg bg-white p-3 text-center text-xl font-bold" data-testid="fraction-final-result">{task.result}</p>}</div>
            {partition && language !== 'en' && <div className="mt-3 space-y-2"><Button type="button" variant="outline" className="w-full whitespace-normal h-auto min-h-11" aria-pressed={partitionActive} data-testid="advanced-fraction-partition-toggle" onClick={() => setPartitionKey(partitionActive ? null : previewKey)}>{partitionActive ? 'Revenir au découpage initial' : task.operation === 'simplification' ? 'Regrouper les parts égales' : 'Redécouper en parts égales'}</Button>{partitionActive && <p className="text-sm" role="status">La quantité coloriée reste identique. Observe les parts, puis réponds à la question.</p>}</div>}
            {task.interval && <div data-testid="fraction-number-line" className="relative mx-3 mt-8 h-14 border-b-2 border-slate-700"><span className="absolute -bottom-7 left-0">{task.interval.min}</span><span className="absolute -bottom-7 right-0">{task.interval.max}</span><span className="absolute bottom-0 h-9 border-l-4 border-teal-600" style={{ left: `${task.interval.position}%` }} aria-label={`Position de ${task.expression}`} /></div>}
          </div><div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Contrôles de l’explication"><Button type="button" variant="outline" size="sm" onClick={() => move(0)}><RotateCcw className="mr-1 h-4 w-4" />Rejouer</Button><Button type="button" variant="outline" size="sm" disabled={!index} onClick={() => move(index - 1)}><ChevronLeft className="mr-1 h-4 w-4" />Précédent</Button><Button type="button" variant="outline" size="sm" onClick={() => { setAuto(value => !value); setPaused(false); }}>{auto ? <Pause className="mr-1 h-4 w-4" /> : <Play className="mr-1 h-4 w-4" />}{auto ? 'Arrêter la lecture' : 'Lecture automatique'}</Button><Button type="button" variant="outline" size="sm" onClick={() => setPaused(value => !value)}>{paused ? <Play className="mr-1 h-4 w-4" /> : <Pause className="mr-1 h-4 w-4" />}{paused ? 'Reprendre' : 'Pause'}</Button><Button type="button" size="sm" disabled={!(!checkpoint || correct) || complete} onClick={() => move(index + 1)}>Suivant<ChevronRight className="ml-1 h-4 w-4" /></Button></div></div>
        </div>
      </section>
    </div>
  </main>;
}
