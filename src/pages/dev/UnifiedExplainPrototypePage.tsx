import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PageMeta } from '@/components/seo/PageMeta';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Pause, Play, RotateCcw } from 'lucide-react';
import { buildMultiplicationEngine, type MultiplicationDigitStep } from '@/utils/unifiedMultiplicationEngine';
import { buildPrototypeEngine, parsePrototypeExpression, type ColumnArithmeticStep, type PrototypeEngine } from '@/utils/unifiedArithmeticEngine';
import { PotenceDivisionRenderer, type PotenceStage } from '@/features/explanations/PotenceDivisionRenderer';
import externalMultiplicationArtifactJson from '@/features/explanations/fixtures/multiplication-33x4.chatgpt.json';
import { divisionFeedback, divisionHints, divisionSupport, previewDivisionContext, teachDivision } from '@/features/explanations/divisionPedagogy';
import { getUnifiedTeachingArtifactEvent, multiplicationDigitEventRef, validateUnifiedTeachingArtifact, type UnifiedTeachingArtifact, type UnifiedTeachingArtifactEvent } from '@/features/explanations/unifiedTeachingArtifact';
import { isFractionExplainExpression, UnifiedFractionExplainSession } from '@/features/explanations/UnifiedFractionExplainSession';
import { UnifiedNumberExplainSession } from '@/features/explanations/UnifiedNumberExplainSession';
import { UnifiedFractionOperationsSession } from '@/features/explanations/UnifiedFractionOperationsSession';
import { isAdvancedFractionExpression } from '@/features/explanations/unifiedFractionOperations';
import { UnifiedPhase7ArtifactSession } from '@/features/explanations/UnifiedPhase7ArtifactSession';
import { shouldUseExistingMathActivityDemo, shouldUsePhase7ArtifactSession, shouldUseGeometryArtifactSession } from '@/features/explanations/unifiedPhase7Routing';
import { UnifiedGeometryArtifactSession } from '@/features/explanations/UnifiedGeometryArtifactSession';
import { geometryTeachingFixtures } from '@/features/explanations/geometryTeachingFixtures';
import { existingMathActivityExamples } from '@/features/explanations/unifiedExistingMathActivity';
import { UnifiedExistingMathActivitySession } from '@/features/explanations/UnifiedExistingMathActivitySession';
import { isUnifiedNumberExpression } from '@/features/explanations/unifiedNumberEngine';
import { resolveLibraryFirstExample, retrieveApprovedUnifiedFractionAdditionArtifact, retrieveApprovedUnifiedTeachingArtifact, type ApprovedFractionAdditionArtifact, type UnifiedArtifactLibraryMetadata } from '@/features/explanations/unifiedTeachingArtifactLibrary';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';
import { narrateArithmeticCompletion, narrateArithmeticIntro, narrateColumnOperation, narrateMultiplicationDigit, narrateMultiplicationSum, type StepNarration } from '@/features/explanations/unifiedTeachingNarration';

type PrototypeEvent = { kind: 'intro' } | { kind: 'calculation'; stepIndex: number; divisionStage?: PotenceStage } | { kind: 'sum'; stepIndex: number } | { kind: 'complete' };

const examples = ['33 × 4', '242 × 46', '247 + 185', '758 + 496', '326 − 157', '502 − 178', '84 ÷ 7', '347 ÷ 6', '1256 ÷ 12'] as const;
const advancedActivityExamples = existingMathActivityExamples;
const metadata = { grade: 'CM1', language: 'fr', country: 'FR', curriculum: 'cycle-3', teachingMethod: 'place-value-column' } as const;
const externalMultiplicationArtifact = externalMultiplicationArtifactJson as unknown as UnifiedTeachingArtifact;

function prototypeCategory(item: string) {
  if (item in geometryTeachingFixtures) return 'Géométrie';
  if (item.startsWith('algebra:')) return 'Algèbre';
  if (item.startsWith('equation:')) return 'Équations';
  if (item.startsWith('inequality:')) return 'Inégalités';
  if (item.startsWith('system:')) return 'Systèmes';
  if (item.startsWith('function:')) return 'Fonctions';
  if (item.startsWith('quadratic:')) return 'Fonctions quadratiques';
  if (item.startsWith('graph:')) return 'Graphiques';
  if (item.startsWith('coordinate:')) return 'Coordonnées';
  if (item.includes('/')) return 'Fractions';
  if (item.includes('%')) return 'Pourcentages';
  if (item.includes('→') || item.includes('unité')) return 'Proportionnalité';
  if (item.includes('écriture décimale')) return 'Fraction → décimal';
  if (item.includes('droite')) return 'Droite graduée';
  return item === '33 × 4' ? 'Opérations' : 'Décimaux';
}

export interface UnifiedExplainStudentContext {
  learnerId: string;
  countryCode?: string;
  curriculum?: string;
  curriculumVersion?: string;
  grade?: string;
  language: 'fr' | 'en';
  subject?: string;
  objective?: string;
  objectiveId?: string;
  topicId?: string;
  learningObjective?: string;
  teachingMethod?: string;
  mathematicalConvention?: string;
  difficultyBand?: string;
  prerequisites?: string[];
  previousAttempts?: number[];
}

export interface UnifiedExplainSessionProps {
  initialExpression?: string;
  studentContext?: UnifiedExplainStudentContext;
  originalHomeworkText?: string;
  onRetryOriginal?: () => void;
}

function buildEvents(engine: PrototypeEngine): PrototypeEvent[] {
  if (engine.operation === 'division') {
    const divisionEvents: PrototypeEvent[] = [{ kind: 'intro' }];
    engine.steps.forEach((step, stepIndex) => {
      if (step.omittedLeadingZero) divisionEvents.push({ kind: 'calculation', stepIndex, divisionStage: 'consider' });
      else {
        if (stepIndex > 0) divisionEvents.push({ kind: 'calculation', stepIndex, divisionStage: 'bring-down' });
        divisionEvents.push({ kind: 'calculation', stepIndex, divisionStage: 'checkpoint' });
        divisionEvents.push({ kind: 'calculation', stepIndex, divisionStage: 'quotient' });
        divisionEvents.push({ kind: 'calculation', stepIndex, divisionStage: 'product' });
        divisionEvents.push({ kind: 'calculation', stepIndex, divisionStage: 'subtract' });
      }
    });
    return [...divisionEvents, { kind: 'complete' }];
  }
  const count = engine.operation === 'multiplication' ? engine.multiplication.digitSteps.length : engine.operation === 'division' ? engine.steps.length : engine.steps.length;
  return [{ kind: 'intro' }, ...Array.from({ length: count }, (_, stepIndex) => ({ kind: 'calculation' as const, stepIndex })), ...(engine.operation === 'multiplication' && engine.multiplication.multiplierDigits.length > 1 ? engine.multiplication.additionSteps.map((_, stepIndex) => ({ kind: 'sum' as const, stepIndex })) : []), { kind: 'complete' }];
}

function isCheckpoint(engine: PrototypeEngine, event: PrototypeEvent) {
  if (event.kind !== 'calculation') return false;
  if (engine.operation === 'division') return event.divisionStage === 'checkpoint';
  if (engine.operation === 'multiplication') return engine.multiplication.digitSteps[event.stepIndex]?.multiplicandColumn === 0;
  return engine.steps[event.stepIndex]?.column === 0;
}

function cell(position: number, content: ReactNode, className = '', active = false) { return <span key={position} data-position={position} data-active-digit={active ? 'true' : undefined} className={cn('flex min-h-10 items-center justify-center rounded-lg', className)}>{content}</span>; }

function UnifiedMathBoard({ engine, event, expression, revealCheckpoint }: { engine: PrototypeEngine; event: PrototypeEvent; expression: string; revealCheckpoint: boolean }) {
  if (engine.operation === 'division') {
    const stepIndex = event.kind === 'calculation' ? event.stepIndex : event.kind === 'complete' ? engine.steps.length - 1 : 0;
    const stage = event.kind === 'calculation' ? event.divisionStage || 'subtract' : event.kind === 'complete' ? 'complete' : 'consider';
    return <PotenceDivisionRenderer engine={engine} stepIndex={stepIndex} stage={stage} />;
  }
  const multiplication = engine.operation === 'multiplication';
  const leftDigits = String(engine.left).split('').map(Number).reverse();
  const rightDigits = String(engine.right).split('').map(Number).reverse();
  const rawSteps = multiplication ? engine.multiplication.digitSteps : engine.steps as ColumnArithmeticStep[];
  const visibleCount = event.kind === 'calculation' ? event.stepIndex + (revealCheckpoint ? 1 : 0) : event.kind === 'intro' ? 0 : rawSteps.length;
  const visibleSteps = rawSteps.slice(0, Math.min(visibleCount, rawSteps.length));
  const columns = Math.max(leftDigits.length, rightDigits.length, rawSteps.length + 1, Object.keys(multiplication ? engine.multiplication.resultDigitsByPosition : (engine as Extract<PrototypeEngine, { operation: 'addition' | 'subtraction' }>).resultDigits).length, 3);
  const gridStyle = { gridTemplateColumns: `2.25rem repeat(${columns}, minmax(2.5rem, 3.5rem))` };
  const active = event.kind === 'calculation' ? rawSteps[Math.min(event.stepIndex, rawSteps.length - 1)] : null;
  const activeMultiplication = multiplication && event.kind === 'calculation' ? engine.multiplication.digitSteps[event.stepIndex] ?? null : null;
  const activeColumnStep = (engine.operation === 'addition' || engine.operation === 'subtraction') && event.kind === 'calculation' ? engine.steps[event.stepIndex] ?? null : null;
  const activeColumn = activeMultiplication?.multiplicandColumn ?? activeColumnStep?.column;
  const activeRow = activeMultiplication?.row ?? 0;
  const carryMap = new Map<number, number>();
  if (multiplication) visibleSteps.filter(step => step.row === activeRow).forEach(step => { if (step.outgoingCarry > 0 && step.carryPosition < leftDigits.length) carryMap.set(step.carryPosition, step.outgoingCarry); });
  else if (engine.operation === 'addition') visibleSteps.forEach(step => { if ((step as ColumnArithmeticStep).outgoing > 0) carryMap.set((step as ColumnArithmeticStep).column + 1, (step as ColumnArithmeticStep).outgoing); });
  const resultDigits: Record<number, number> = {};
  visibleSteps.forEach(step => { resultDigits[multiplication ? (step as MultiplicationDigitStep).resultPosition : (step as ColumnArithmeticStep).column] = multiplication ? (step as MultiplicationDigitStep).writtenDigit : (step as ColumnArithmeticStep).writtenDigit; });
  if (multiplication && visibleSteps.length === rawSteps.length) { const last = visibleSteps.at(-1)?.outgoingCarry || 0; if (last > 0) resultDigits[leftDigits.length + activeRow] = last; }
  const partialRows = multiplication ? engine.multiplication.partialProducts.flatMap(partial => { const rowSteps = visibleSteps.filter(step => step.row === partial.row); if (!rowSteps.length) return []; const digits: Record<number, number> = {}; rowSteps.forEach(step => { digits[step.resultPosition] = step.writtenDigit; }); if (rowSteps.length === leftDigits.length && rowSteps.at(-1)?.outgoingCarry) digits[leftDigits.length + partial.row] = rowSteps.at(-1)!.outgoingCarry; return [{ row: partial.row, digits }]; }) : [{ row: 0, digits: resultDigits }];
  const additionVisible = multiplication && event.kind === 'sum' ? engine.multiplication.additionSteps.slice(0, event.stepIndex + 1) : multiplication && event.kind === 'complete' ? engine.multiplication.additionSteps : [];
  const additionDigits: Record<number, number> = {}; additionVisible.forEach(step => { additionDigits[step.column] = step.writtenDigit; });
  const operator = multiplication ? '×' : engine.operation === 'addition' ? '+' : '−';

  return <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner dark:border-sky-900 dark:bg-sky-950/30" data-testid="unified-math-board"><div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200"><span>{event.kind === 'sum' ? 'Addition des produits' : active ? 'Calcul de la colonne active' : event.kind === 'complete' ? 'Calcul terminé' : 'Préparation'}</span><span>{expression}</span></div><div className="mx-auto max-w-sm overflow-hidden rounded-xl bg-white px-3 py-5 shadow-sm dark:bg-slate-950 sm:px-5">
    <div className="grid gap-1 text-center font-mono text-sm font-bold text-slate-600 dark:text-slate-300" style={gridStyle} data-testid="carry-row"><span />{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const value = carryMap.get(position); return cell(position, value ?? '', value && activeColumn === position ? 'bg-amber-100 text-amber-900' : ''); })}</div>
    <div className="grid gap-1 text-center font-mono text-2xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} data-testid="multiplicand-row"><span />{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const digit = leftDigits[leftDigits.length - 1 - position]; return cell(position, digit ?? '', activeColumn === position ? 'bg-amber-100 text-amber-950' : '', activeColumn === position); })}</div>
    <div className="grid gap-1 text-center font-mono text-2xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} data-testid="multiplier-row"><span className="text-xl font-sans font-normal text-slate-500">{operator}</span>{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const digit = rightDigits[rightDigits.length - 1 - position]; const highlighted = multiplication ? activeMultiplication?.row === position : activeColumn === position; return cell(position, digit ?? '', highlighted ? 'bg-amber-100 text-amber-950' : '', highlighted); })}</div>
    <div className="my-2 border-t-2 border-slate-400 dark:border-slate-600" />
    <div className="space-y-1" data-testid="partial-products">{partialRows.map(row => <div className="grid gap-1 text-center font-mono text-xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} key={row.row} data-testid={`partial-product-${row.row}`}><span className="text-xs font-sans text-slate-400">{row.row > 0 ? '+' : ''}</span>{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const isCurrent = active && (multiplication ? (active as MultiplicationDigitStep).resultPosition === position : (active as ColumnArithmeticStep).column === position); return cell(position, row.digits[position] ?? '', isCurrent ? 'bg-emerald-100 text-emerald-900' : ''); })}</div>)}</div>
    {multiplication && engine.multiplication.partialProducts.length > 1 && additionVisible.length > 0 && <><div className="my-2 border-t-2 border-slate-400 dark:border-slate-600" data-testid="final-addition-separator" /><div className="grid gap-1 text-center font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300" style={gridStyle} data-testid="final-total"><span />{Array.from({ length: columns }, (_, index) => cell(columns - index - 1, additionDigits[columns - index - 1] ?? ''))}</div></>}
    {event.kind === 'complete' && <p className="mt-3 text-center text-sm font-medium text-emerald-800 dark:text-emerald-200">{expression} = {engine.result}</p>}
  </div></div>;
}

function UnifiedExplainSessionCore({ initialExpression = '33 × 4', studentContext, originalHomeworkText, onRetryOriginal, preloadedArtifact, resolvedArtifactMetadata }: UnifiedExplainSessionProps & { preloadedArtifact?: UnifiedTeachingArtifact | null; resolvedArtifactMetadata?: UnifiedArtifactLibraryMetadata | null }) {
  const demoMode = !studentContext;
  const [selectedExpression, setSelectedExpression] = useState<string>(initialExpression);
  const [eventIndex, setEventIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoPlaying, setAutoPlaying] = useState(true);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [guided, setGuided] = useState(false);
  const [divisionGrade, setDivisionGrade] = useState<'CM1' | 'CM2'>(studentContext?.grade === 'CM1' ? 'CM1' : 'CM2');
  const [independent, setIndependent] = useState(false);
  const [methodHelp, setMethodHelp] = useState(false);
  const parsed = parsePrototypeExpression(selectedExpression);
  const engine = useMemo(() => buildPrototypeEngine(parsed.operation, parsed.left, parsed.right), [parsed.operation, parsed.left, parsed.right]);
  const events = useMemo(() => buildEvents(engine), [engine]);
  const event = events[Math.min(eventIndex, events.length - 1)];
  const isDivision = engine.operation === 'division';
  const multiplicationEngine = engine.operation === 'multiplication' ? engine.multiplication : null;
  const multiplicationStep = engine.operation === 'multiplication' && event.kind === 'calculation' ? engine.multiplication.digitSteps[event.stepIndex] ?? null : null;
  const columnStep = (engine.operation === 'addition' || engine.operation === 'subtraction') && event.kind === 'calculation' ? engine.steps[event.stepIndex] ?? null : null;
  const divisionStep = engine.operation === 'division' && event.kind === 'calculation' ? engine.steps[event.stepIndex] ?? null : null;
  const divisionContext = {
    ...(studentContext ? {
      countryCode: studentContext.countryCode,
      curriculum: studentContext.curriculum,
      curriculumVersion: studentContext.curriculumVersion,
      grade: studentContext.grade,
      language: studentContext.language,
      subject: studentContext.subject,
      objective: studentContext.objective,
      prerequisites: studentContext.prerequisites,
      previousAttempts: studentContext.previousAttempts,
      convention: studentContext.countryCode === 'fr' ? 'potence' as const : undefined,
    } : previewDivisionContext(divisionGrade)),
    difficulty: methodHelp ? 'method' as const : undefined,
  };
  const checkpoint = isCheckpoint(engine, event) && !(isDivision && independent);
  const checkpointRevealed = feedback?.startsWith('Correct') === true;
  const expected = divisionStep?.quotientDigit ?? multiplicationStep?.intermediate ?? columnStep?.intermediate ?? 0;
  const canAdvance = !paused && (!checkpoint || checkpointRevealed);
  const divisionStage = event.kind === 'calculation' ? event.divisionStage : undefined;
  const learnerArtifactMetadata = resolvedArtifactMetadata ?? null;
  const originalExpression = originalHomeworkText ? extractExpressionFromText(originalHomeworkText) : null;
  const candidateArtifact = !studentContext ? externalMultiplicationArtifact : preloadedArtifact ?? null;
  const artifactIssues = multiplicationEngine && candidateArtifact && selectedExpression === candidateArtifact.canonicalExample.expression
    ? validateUnifiedTeachingArtifact(candidateArtifact, multiplicationEngine, selectedExpression)
    : [];
  const artifactMatchesLearner = demoMode || Boolean(learnerArtifactMetadata && candidateArtifact &&
    learnerArtifactMetadata.countryCode === candidateArtifact.metadata.countryCode &&
    learnerArtifactMetadata.curriculum === candidateArtifact.metadata.curriculum &&
    learnerArtifactMetadata.curriculumVersion === candidateArtifact.metadata.curriculumVersion &&
    learnerArtifactMetadata.schoolLevel === candidateArtifact.metadata.schoolLevel &&
    learnerArtifactMetadata.language === candidateArtifact.metadata.language &&
    learnerArtifactMetadata.learningObjective === candidateArtifact.metadata.learningObjective &&
    learnerArtifactMetadata.teachingMethod === candidateArtifact.metadata.teachingMethod &&
    learnerArtifactMetadata.mathematicalConvention === candidateArtifact.metadata.mathematicalConvention &&
    learnerArtifactMetadata.difficultyBand === candidateArtifact.metadata.difficultyBand &&
    (learnerArtifactMetadata.objectiveId ?? '') === (candidateArtifact.metadata.objectiveId ?? '')
  );
  const artifactUsable = multiplicationEngine !== null && Boolean(candidateArtifact) && selectedExpression === candidateArtifact?.canonicalExample.expression && artifactIssues.length === 0 && artifactMatchesLearner;
  const authoredEventRef = event.kind === 'calculation' && multiplicationStep
    ? multiplicationDigitEventRef(multiplicationStep)
    : event.kind === 'sum' && engine.operation === 'multiplication'
      ? `multiplication:sum:column${engine.multiplication.additionSteps[event.stepIndex]?.column}`
      : event.kind;
  const authoredEvent = artifactUsable && candidateArtifact ? getUnifiedTeachingArtifactEvent(candidateArtifact, authoredEventRef) : null;
  let stepNarration: StepNarration | null = null;
  if (multiplicationStep) stepNarration = narrateMultiplicationDigit(multiplicationStep);
  else if (event.kind === 'sum' && engine.operation === 'multiplication') {
    const sumStep = engine.multiplication.additionSteps[event.stepIndex];
    if (sumStep) stepNarration = narrateMultiplicationSum(sumStep);
  } else if (columnStep && (engine.operation === 'addition' || engine.operation === 'subtraction')) {
    stepNarration = narrateColumnOperation(engine.operation, columnStep);
  }
  const title = event.kind === 'intro' ? 'Regardons un exemple différent' : event.kind === 'complete' ? 'Méthode terminée' : event.kind === 'sum' ? 'Additionnons les produits partiels' : engine.operation === 'division' ? divisionStage === 'consider' ? 'Réunissons les chiffres nécessaires' : divisionStage === 'bring-down' ? 'Abaisser le chiffre suivant' : divisionStage === 'checkpoint' ? 'À toi de trouver le quotient' : 'Construisons la division' : 'Calculons la colonne active';
  const arithmeticOperation = engine.operation === 'multiplication' || engine.operation === 'addition' || engine.operation === 'subtraction' ? engine.operation : null;
  const explanation = isDivision
    ? teachDivision(engine, divisionStage ?? (event.kind === 'complete' ? 'complete' : 'intro'), divisionStep, divisionContext)
    : authoredEvent?.explanation ?? (checkpoint && !checkpointRevealed && stepNarration?.checkpointExplanation
      ? stepNarration.checkpointExplanation
      : event.kind === 'intro' && arithmeticOperation
      ? narrateArithmeticIntro(selectedExpression, arithmeticOperation)
      : event.kind === 'complete' && arithmeticOperation
        ? narrateArithmeticCompletion(selectedExpression, engine.result, arithmeticOperation)
        : stepNarration?.explanation ?? '');
  const checkpointQuestion = isDivision && divisionStep
    ? `Combien de groupes de ${engine.right} peux-tu faire avec ${divisionStep.partialDividend} sans dépasser cette quantité ?`
    : authoredEvent?.question ?? stepNarration?.question ?? '';
  const hints = isDivision && divisionStep ? divisionHints(divisionStep, engine.right) : authoredEvent?.hints ?? stepNarration?.hints ?? [];
  const moveTo = (index: number) => { setEventIndex(Math.max(0, Math.min(events.length - 1, index))); setPaused(false); setAutoPlaying(false); setAnswer(''); setFeedback(null); setHintLevel(0); setAttempts(0); setGuided(false); setMethodHelp(false); };
  useEffect(() => { if (checkpoint) { setPaused(true); setAutoPlaying(false); } }, [checkpoint, eventIndex]);
  useEffect(() => { if (!autoPlaying || paused || checkpoint || event.kind === 'complete') return undefined; const timer = window.setTimeout(() => { setEventIndex(index => Math.min(events.length - 1, index + 1)); }, 900); return () => window.clearTimeout(timer); }, [autoPlaying, paused, checkpoint, event.kind, eventIndex, events.length]);
  const submitAnswer = () => {
    const input = answer.trim().replace(/\s/g, '');
    if (input === String(expected)) {
      setFeedback(isDivision ? 'Correct. Tu as trouvé la quantité à donner à chaque part.' : `Correct : ${expected}. On peut continuer.`);
      setPaused(false);
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    if (engine.operation === 'division' && divisionStep) {
      setFeedback(divisionFeedback(divisionStep, engine.right, /^\d$/.test(input) ? Number(input) : null, nextAttempts));
      if (nextAttempts >= 2) setMethodHelp(true);
    } else {
      const guess = Number(input);
      const remediation = authoredEvent?.remediation;
      const targeted = Number.isFinite(guess) && guess < expected
        ? remediation?.tooLow
        : Number.isFinite(guess) && guess > expected
          ? remediation?.tooHigh
          : remediation?.incorrect;
      setFeedback(targeted ?? (Number.isFinite(guess) && guess < expected
        ? `Le résultat est trop petit. Reprends ${checkpointQuestion.toLowerCase()}`
        : Number.isFinite(guess) && guess > expected
          ? `Le résultat est trop grand. Reprends ${checkpointQuestion.toLowerCase()}`
          : `Vérifie le calcul demandé : ${checkpointQuestion}`));
      if (nextAttempts >= 2) setGuided(true);
    }
  };
  const selectExpression = (expression: string) => { setSelectedExpression(expression); setIndependent(false); if (expression === '1256 ÷ 12') setDivisionGrade('CM2'); setEventIndex(0); setPaused(false); setAutoPlaying(true); setAnswer(''); setFeedback(null); setHintLevel(0); setAttempts(0); setGuided(false); setMethodHelp(false); };

  return <main className={demoMode ? "min-h-screen bg-[#F7F8FC] px-4 pb-24 pt-6 text-[#17213C] dark:bg-slate-950 dark:text-slate-100" : "min-h-0 bg-transparent text-foreground"}><PageMeta title="Stuwy Explain · Prototype unifié" description="Prototype Stuwy Explain avec explication et animation synchronisées." />{demoMode && <div className="mx-auto max-w-5xl"><header className="mb-5"><p className="text-sm font-bold text-[#087F68]">Prototype phase 2 · Stuwy Explain</p><h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Une seule explication, du calcul à l’essai</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#667085] dark:text-slate-300">Nous travaillons avec un exemple différent : <strong>{selectedExpression}</strong>. Le tableau, l’explication et tes questions avancent ensemble.</p></header></div>}<div className={demoMode ? "mx-auto max-w-5xl" : "w-full"}><section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6" data-testid={demoMode ? "unified-explain-prototype" : "unified-explain-tutor-session"}><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{demoMode ? `Exemple similaire · ${isDivision ? divisionGrade : metadata.grade} · ${metadata.language.toUpperCase()}` : `Exemple similaire · ${studentContext?.grade ?? ""} · ${studentContext?.language.toUpperCase()}`}</p><h2 className="mt-1 text-xl font-bold">{title}</h2></div><span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">Étape {eventIndex} / {events.length - 1}</span></div>{demoMode && <div className="mb-5 flex flex-wrap gap-2" aria-label="Choisir un exemple">{examples.map(expression => <Button key={expression} type="button" size="sm" variant={selectedExpression === expression ? 'default' : 'outline'} onClick={() => selectExpression(expression)}>{expression}</Button>)}</div>}{demoMode && isDivision && <div className="mb-4 flex flex-wrap items-center gap-2 text-sm"><label htmlFor="division-preview-grade">Profil de démonstration</label><select id="division-preview-grade" className="rounded border bg-background px-2 py-1" value={divisionGrade} onChange={event => setDivisionGrade(event.target.value === 'CM1' ? 'CM1' : 'CM2')}><option value="CM1" disabled={selectedExpression === '1256 ÷ 12'}>France · CM1</option><option value="CM2">France · CM2</option></select>{selectedExpression === '1256 ÷ 12' && <span>Approfondissement · diviseur à deux chiffres</span>}</div>}<div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={events.length - 1} aria-valuenow={eventIndex}><div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${(eventIndex / Math.max(1, events.length - 1)) * 100}%` }} /></div><div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start"><div className="order-2 min-w-0 space-y-4 lg:order-1"><div className="rounded-xl border border-teal-100 bg-teal-50 p-4 dark:border-teal-900 dark:bg-teal-950/30"><p className="text-xs font-bold uppercase tracking-wide text-teal-800 dark:text-teal-200" data-testid="teaching-content-provenance">{artifactUsable ? 'Explication du professeur · contenu externe validé' : 'Explication du professeur'}</p><p className="mt-2 text-base leading-7 text-slate-800 dark:text-slate-100" data-testid="unified-teacher-text" data-content-source={artifactUsable ? 'external-validated' : 'engine-derived'}>{explanation}</p>{authoredEvent?.visualAid && <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300" data-testid="authored-visual-aid">{authoredEvent.visualAid.description}</p>}</div>{checkpoint && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30" data-testid="unified-checkpoint"><p className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">À toi</p><h3 className="mt-2 font-bold" data-testid="unified-checkpoint-question">{checkpointQuestion}</h3><form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); submitAnswer(); }}><input aria-label="Ta réponse" inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-amber-300 bg-white px-3 text-slate-900" placeholder="Ta réponse" /><Button type="submit" disabled={!answer.trim()}>Valider</Button></form>{feedback && <p role="status" className={cn('mt-3 text-sm font-medium', feedback.startsWith('Correct') ? 'text-emerald-700' : 'text-rose-700')} data-testid="unified-feedback">{feedback}</p>}<div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setHintLevel(level => Math.min(2, level + 1))}><Lightbulb className="mr-1 h-4 w-4" />Indice {hintLevel > 0 ? `(${hintLevel}/2)` : ''}</Button>{guided && <span className="rounded-md bg-white px-3 py-2 text-sm text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200" data-testid="guided-demonstration">{authoredEvent?.remediation?.afterRepeatedErrors ?? (divisionStep && engine.operation === 'division' ? divisionSupport(divisionStep, engine.right) : `Démonstration guidée : ${checkpointQuestion} ${expected}.`)}</span>}</div>{hintLevel > 0 && <p className="mt-2 text-sm text-amber-900 dark:text-amber-100" data-testid="unified-hint">{hints[hintLevel - 1]}</p>}{divisionStep && engine.operation === 'division' && (checkpointRevealed
    ? <Button className="mt-3" type="button" size="sm" variant="outline" onClick={() => { moveTo(eventIndex + 1); setIndependent(true); }}>Poursuivre en autonomie</Button>
    : <DivisionCheckpointHelp key={eventIndex} divisor={engine.right} step={divisionStep} showMethod={methodHelp} onShowMethod={() => setMethodHelp(true)} canDemonstrate={attempts >= 2} onDemonstrate={() => setGuided(true)} />)}</div>}{event.kind === 'complete' && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30" data-testid="unified-complete"><div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-700" /><div><h3 className="font-bold">Méthode terminée</h3><p className="mt-1 text-sm leading-6">Tu peux maintenant retourner à ton exercice original et essayer seul.</p></div></div><Button type="button" className="mt-4 w-full" onClick={() => onRetryOriginal ? onRetryOriginal() : window.history.back()}>Retourner à mon exercice original</Button></div>}</div><div className="order-1 min-w-0 lg:order-2"><UnifiedMathBoard engine={engine} event={event} expression={selectedExpression} revealCheckpoint={checkpointRevealed} /><div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Contrôles de l’explication"><Button type="button" variant="outline" size="sm" onClick={() => { setIndependent(false); moveTo(0); }}><RotateCcw className="mr-1 h-4 w-4" />Rejouer</Button><Button type="button" variant="outline" size="sm" disabled={eventIndex === 0} onClick={() => moveTo(eventIndex - 1)}><ChevronLeft className="mr-1 h-4 w-4" />Précédent</Button><Button type="button" variant="outline" size="sm" onClick={() => { setAutoPlaying(value => !value); setPaused(false); }}>{autoPlaying ? <Pause className="mr-1 h-4 w-4" /> : <Play className="mr-1 h-4 w-4" />}{autoPlaying ? 'Arrêter la lecture' : 'Lecture automatique'}</Button><Button type="button" variant="outline" size="sm" onClick={() => setPaused(value => !value)}>{paused ? <Play className="mr-1 h-4 w-4" /> : <Pause className="mr-1 h-4 w-4" />}{paused ? 'Reprendre' : 'Pause'}</Button><Button type="button" size="sm" disabled={!canAdvance || eventIndex === events.length - 1} onClick={() => moveTo(eventIndex + 1)}>Suivant<ChevronRight className="ml-1 h-4 w-4" /></Button></div><p className="mt-2 text-center text-xs text-slate-500" aria-live="polite">{paused ? 'Séquence en pause' : autoPlaying ? 'Lecture automatique synchronisée' : 'Séquence en pause manuelle'}</p></div></div></section></div></main>;
}

/** Resolve a compatible approved library artifact before mounting the interactive session. */
function UnifiedArithmeticExplainSession(props: UnifiedExplainSessionProps = {}) {
  const { initialExpression = '33 × 4', studentContext, originalHomeworkText } = props;
  const originalExpression = originalHomeworkText ? extractExpressionFromText(originalHomeworkText) : null;
  const learnerId = studentContext?.learnerId;
  const language = studentContext?.language ?? 'fr';
  const topicId = studentContext?.topicId;
  const objectiveId = studentContext?.objectiveId;
  const hasStudentContext = Boolean(studentContext);
  const [resolution, setResolution] = useState<{ key: string; expression: string; artifact: UnifiedTeachingArtifact | null; metadata: UnifiedArtifactLibraryMetadata | null } | null>(null);
  const key = `${learnerId ?? 'demo'}:${originalExpression ?? initialExpression}:${topicId ?? ''}:${objectiveId ?? ''}:${language}`;
  useEffect(() => {
    let active = true;
    if (!hasStudentContext || !originalExpression || !learnerId) {
      setResolution({ key, expression: initialExpression, artifact: null, metadata: null });
      return () => { active = false; };
    }
    setResolution(null);
    void retrieveApprovedUnifiedTeachingArtifact({ learnerId, originalExpression, language, topicId, objectiveId })
      .then((hit) => { if (active) setResolution({ key, expression: resolveLibraryFirstExample(hit, initialExpression), artifact: hit?.artifact ?? null, metadata: hit?.metadata ?? null }); })
      .catch(() => { if (active) setResolution({ key, expression: initialExpression, artifact: null, metadata: null }); });
    return () => { active = false; };
  }, [key, hasStudentContext, learnerId, language, topicId, objectiveId, originalExpression, initialExpression]);
  if (!resolution || resolution.key !== key) return <div className="p-4 text-sm" role="status">{studentContext?.language === 'fr' ? 'Recherche d’un exemple pédagogique…' : 'Looking for a teaching example…'}</div>;
  return <UnifiedExplainSessionCore {...props} initialExpression={resolution.expression} preloadedArtifact={resolution.artifact} resolvedArtifactMetadata={resolution.metadata} />;
}

function UnifiedFractionLibrarySession(props: UnifiedExplainSessionProps) {
  const context = props.studentContext;
  const expression = props.originalHomeworkText
    ? extractExpressionFromText(props.originalHomeworkText) ?? props.initialExpression ?? ''
    : props.initialExpression ?? '';
  const key = `${context?.learnerId ?? ''}:${context?.topicId ?? ''}:${context?.objectiveId ?? ''}:${expression}:${context?.language ?? 'fr'}`;
  const [resolution, setResolution] = useState<{ key: string; artifact: ApprovedFractionAdditionArtifact | null } | null>(null);
  useEffect(() => {
    let active = true;
    if (!context?.learnerId || !context.topicId || !context.objectiveId || !expression) {
      setResolution({ key, artifact: null });
      return () => { active = false; };
    }
    setResolution(null);
    void retrieveApprovedUnifiedFractionAdditionArtifact({
      learnerId: context.learnerId,
      originalExpression: expression,
      language: context.language,
      topicId: context.topicId,
      objectiveId: context.objectiveId,
    }).then(hit => { if (active) setResolution({ key, artifact: hit?.artifact ?? null }); })
      .catch(() => { if (active) setResolution({ key, artifact: null }); });
    return () => { active = false; };
  }, [key, context?.learnerId, context?.topicId, context?.objectiveId, context?.language, expression]);

  if (!resolution || resolution.key !== key) return <div className="p-4 text-sm" role="status">{context?.language === 'fr' ? 'Recherche d’un exemple de fractions approuvé…' : 'Looking for an approved fraction example…'}</div>;
  if (!resolution.artifact) return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-slate-900" data-testid="fraction-artifact-unavailable">
    <h2 className="font-bold">{context?.language === 'fr' ? 'Aucun exemple de fractions approuvé ne correspond à cet élève.' : 'No approved fraction example matches this learner.'}</h2>
    <p className="mt-2 text-sm leading-6">{context?.language === 'fr' ? 'Aucun contenu de démonstration local ne sera présenté dans un parcours élève.' : 'Local demonstration content is not shown in a learner session.'}</p>
    {props.onRetryOriginal && <Button type="button" className="mt-3" onClick={props.onRetryOriginal}>{context?.language === 'fr' ? 'Retourner à l’exercice original' : 'Return to the original exercise'}</Button>}
  </section>;
  return <UnifiedFractionExplainSession {...props} authoredArtifact={resolution.artifact} />;
}

/** Route supported fraction tasks through the same unified explanation entry point. */
export function UnifiedExplainSession(props: UnifiedExplainSessionProps = {}) {
  const expression = props.initialExpression?.trim() ?? '';
  const originalFractionExpression = isFractionExplainExpression(expression)
    ? expression
    : props.originalHomeworkText?.match(/\d+\s*\/\s*\d+\s*\+\s*\d+\s*\/\s*\d+/)?.[0];
  if (shouldUseGeometryArtifactSession(expression, Boolean(props.studentContext))) return <UnifiedGeometryArtifactSession key={props.initialExpression} {...props} />;
  // Keep the mature development demonstrations available for non-fixture tasks.
  // Real learners always use the authenticated approved-library lookup.
  if (shouldUsePhase7ArtifactSession(expression, Boolean(props.studentContext))) return <UnifiedPhase7ArtifactSession key={props.initialExpression} {...props} />;
  if (shouldUseExistingMathActivityDemo(expression, Boolean(props.studentContext))) return <UnifiedExistingMathActivitySession key={props.initialExpression} {...props} />;
  if (isAdvancedFractionExpression(props.initialExpression ?? '')) return <UnifiedFractionOperationsSession key={props.initialExpression} {...props} />;
  if (originalFractionExpression && isFractionExplainExpression(originalFractionExpression)) {
    const fractionProps = { ...props, initialExpression: originalFractionExpression };
    if (props.studentContext) return <UnifiedFractionLibrarySession key={originalFractionExpression} {...fractionProps} />;
    return <UnifiedFractionExplainSession key={originalFractionExpression} {...fractionProps} />;
  }
  if (isUnifiedNumberExpression(props.initialExpression ?? '')) {
    return <UnifiedNumberExplainSession key={props.initialExpression} {...props} />;
  }
  return <UnifiedArithmeticExplainSession {...props} />;
}

function DivisionCheckpointHelp({ divisor, step, showMethod, onShowMethod, canDemonstrate, onDemonstrate }: {
  divisor: number;
  step: DivisionStep;
  showMethod: boolean;
  onShowMethod: () => void;
  canDemonstrate: boolean;
  onDemonstrate: () => void;
}) {
  const [factor, setFactor] = useState<number | null>(null);
  const [rounds, setRounds] = useState(0);
  return (
    <div className="mt-3 space-y-3 text-sm">
      <Button type="button" variant="outline" size="sm" aria-expanded={showMethod} onClick={onShowMethod}>Je ne comprends pas la méthode</Button>
      {showMethod && <div data-testid="division-method-help" className="space-y-2">
        <p>Imagine une assiette pour chacune des {divisor} parts. À chaque tour, ajoute un jeton sur chaque assiette. Tu peux faire un essai et comparer à ce que tu as.</p>
        <div aria-hidden="true" className="flex flex-wrap gap-1">
          {Array.from({ length: divisor }, (_, index) => <span key={index} className="min-w-6 rounded-full border border-amber-400 px-1 text-center">{rounds}</span>)}
        </div>
        <p role="status">{rounds * divisor} jetons distribués sur {step.partialDividend}.</p>
        <Button type="button" size="sm" variant="outline" disabled={rounds >= 9} onClick={() => setRounds(count => count + 1)}>Ajouter un jeton par part</Button>
        {rounds > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => setRounds(count => count - 1)}>Retirer un tour</Button>}
      </div>}
      <details>
        <summary className="cursor-pointer">Table de {divisor}</summary>
        <div className="mt-2 flex flex-wrap gap-1" aria-label="Choisir un multiple">
          {Array.from({ length: 10 }, (_, index) => (
            <Button key={index} type="button" size="sm" variant="outline" aria-pressed={factor === index}
              aria-label={`Essayer ${index} × ${divisor}`} onClick={() => setFactor(index)}>{index}</Button>
          ))}
        </div>
        {factor !== null && <p className="mt-2" role="status">{factor} × {divisor} = {factor * divisor}</p>}
      </details>
      {canDemonstrate && <Button type="button" size="sm" variant="outline" onClick={onDemonstrate}>Voir une démonstration guidée</Button>}
    </div>
  );
}

export default function UnifiedExplainPrototypePage() {
  const [example, setExample] = useState('33 × 4');
  const examples = ['33 × 4', '3/4 + 1/2', '3/4 − 1/4', '3/4 ? 2/3', '2/3 × 3/4', '3/4 ÷ 1/2', '6/8 en fraction simplifiée', '3/4 = ?/8', '7/4 en nombre mixte', '1 3/4 en fraction impropre', 'Placer 3/4 sur la droite', '12,35 + 2', '25 % de 80', '20 sur 80 en pourcentage', '80 après augmentation de 10 %', '80 après réduction de 10 %', '3 → 12 ; 5 → ?', '12 ÷ 3 pour une unité', 'Placer 1,25 sur la droite', 'Décomposer 12,35', '2,05 ? 2,5', '3/4 en écriture décimale', ...advancedActivityExamples, ...Object.keys(geometryTeachingFixtures)];
  return <div>
    <nav className="mx-auto flex max-w-5xl flex-wrap gap-2 px-4 pt-12 sm:pt-4" aria-label="Sélection du prototype pédagogique">
      {examples.map(item=><Button key={item} type="button" size="sm" variant={example===item?'default':'outline'} className="h-auto min-h-9 max-w-full whitespace-normal text-left" onClick={()=>setExample(item)}>{prototypeCategory(item)} · {item}</Button>)}
    </nav>
    <UnifiedExplainSession key={example} initialExpression={example} />
  </div>;
}
