import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PageMeta } from '@/components/seo/PageMeta';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Eye, HelpCircle, Lightbulb, MoreHorizontal, Pause, Pencil, Play, RotateCcw, X } from 'lucide-react';
import { UnifiedMultiplicationMathBoard, type BoardColumnChoice } from '@/features/explanations/UnifiedMultiplicationMathBoard';
import { MultiplicationVisualAssistance, type MultiplicationAssistanceChoice } from '@/features/explanations/MultiplicationVisualAssistance';
import { buildPrototypeEngine, parsePrototypeExpression, type ColumnArithmeticStep, type DivisionStep, type PrototypeEngine } from '@/utils/unifiedArithmeticEngine';
import { PotenceDivisionRenderer, type PotenceStage } from '@/features/explanations/PotenceDivisionRenderer';
import externalMultiplicationArtifactJson from '@/features/explanations/fixtures/multiplication-33x4.chatgpt.json';
import cm1MultiplicationReviewBatchJson from '@/features/explanations/fixtures/cm1-multiplications-review-batch.json';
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
import { adaptiveColumnIntro, narrateArithmeticCompletion, narrateArithmeticIntro, narrateColumnOperation, narrateMultiplicationDigit, narrateMultiplicationSum, type StepNarration } from '@/features/explanations/unifiedTeachingNarration';
import { buildMultiplicationCheckpoints, checkpointFeedback, classifyMultiplicationResponse, chooseInitialMultiplicationAssistance, chooseMultiplicationTransfer, decreaseMultiplicationAssistance, increaseMultiplicationAssistance, normalizeCheckpointAnswer, shouldReduceSupport, untriedDecisionKindsAfter, type MultiplicationAssistanceMode, type MultiplicationCheckpoint, type MultiplicationCheckpointTarget } from '@/features/explanations/multiplicationCheckpointEngine';
import { columnCompletionPraise, columnConsequence, columnDemonstration, columnExpression, columnInstruction, columnLead, columnRetryFeedback, columnWriteAction, divisionConsequence, DECISION_EXHAUSTED_FEEDBACK, derivePresentation, isCorrectFeedback, multiplicationCompletionPraise, multiplicationConsequence, multiplicationExpression, multiplicationInstruction, multiplicationLead, multiplicationWriteAction, STUDENT_TURN_LABEL, sumConsequence, sumExpression, sumInstruction, sumLead, sumWriteAction } from '@/features/explanations/teacherDialogue';
import { classifyCheckpointEvidence } from '@/features/explanations/decisionCheckpoint';
import { resolveAdaptiveTeachingPolicy } from '@/features/explanations/adaptiveTeachingPolicy';
import { resolveMultiplicationMethod } from '@/features/explanations/adaptiveTeachingPolicy';
import { multiplicationConceptIntro, multiplicationRemediation, suggestMultiplicationRemediation, originalMultiplicationFeedback, hasGroupBasedMultiplicationCopy } from '@/features/explanations/multiplicationPedagogy';
import { createLearningSessionId, getLearningEvidenceSummary, recordLearningEvidence } from '@/services/learningEvidence';
import { getObjectiveMasterySnapshot } from '@/lib/mastery';

type PrototypeEvent = { kind: 'intro' } | { kind: 'calculation'; stepIndex: number; divisionStage?: PotenceStage } | { kind: 'sum'; stepIndex: number } | { kind: 'complete' };

const examples = ['33 × 4', '23 × 4', '47 × 3', '126 × 5', '23 × 3', '105 × 4', '99 × 9', '999 × 9', '24 × 13', '206 × 14', '0 × 9', '242 × 46', '247 + 185', '758 + 496', '326 − 157', '502 − 178', '84 ÷ 7', '347 ÷ 6', '1256 ÷ 12'] as const;
const advancedActivityExamples = existingMathActivityExamples;
const metadata = { grade: 'CM1', language: 'fr', country: 'FR', curriculum: 'cycle-3', teachingMethod: 'place-value-column' } as const;
const externalMultiplicationArtifact = externalMultiplicationArtifactJson as unknown as UnifiedTeachingArtifact;
const cm1MultiplicationReviewArtifacts = cm1MultiplicationReviewBatchJson as unknown as UnifiedTeachingArtifact[];

function prototypeCategory(item: string) {
  if (item.includes('×')) return 'Opérations';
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
  originalHomeworkAttempt?: { question: string; answer: string };
  onRetryOriginal?: () => void;
  onClose?: () => void;
  /** Synthetic preview sessions never query or write real learner evidence. */
  evidenceMode?: 'live' | 'synthetic';
  /** Provider-free QA control; real sessions derive a conservative default from mastery/evidence. */
  initialAssistanceMode?: MultiplicationAssistanceMode;
  /** Keeps the shared player focused while reviewing authored artifacts without a learner account. */
  reviewMode?: boolean;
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
  const count = engine.operation === 'multiplication' ? engine.multiplication.digitSteps.length : engine.steps.length;
  return [{ kind: 'intro' }, ...Array.from({ length: count }, (_, stepIndex) => ({ kind: 'calculation' as const, stepIndex })), ...(engine.operation === 'multiplication' && engine.multiplication.multiplierDigits.length > 1 ? engine.multiplication.additionSteps.map((_, stepIndex) => ({ kind: 'sum' as const, stepIndex })) : []), { kind: 'complete' }];
}

function NumericKeypad({ onDigit, onClear, onDelete }: { onDigit: (digit: string) => void; onClear: () => void; onDelete: () => void }) {
  return <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Clavier numérique" data-testid="unified-numeric-keypad">
    {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map(key => <Button
      key={key}
      type="button"
      variant="outline"
      className="min-h-11 touch-manipulation text-lg font-semibold"
      aria-label={key === 'C' ? 'Effacer la réponse' : key === '⌫' ? 'Supprimer le dernier chiffre' : `Saisir ${key}`}
      onClick={() => key === 'C' ? onClear() : key === '⌫' ? onDelete() : onDigit(key)}
    >{key}</Button>)}
  </div>;
}

function isCheckpoint(engine: PrototypeEngine, event: PrototypeEvent) {
  if (event.kind !== 'calculation') return false;
  if (engine.operation === 'division') return event.divisionStage === 'checkpoint';
  if (engine.operation === 'multiplication') return engine.multiplication.digitSteps[event.stepIndex]?.multiplicandColumn === 0;
  return engine.steps[event.stepIndex]?.column === 0;
}

function cell(position: number, content: ReactNode, className = '', active = false) { return <span key={position} data-position={position} data-active-digit={active ? 'true' : undefined} className={cn('flex min-h-10 items-center justify-center rounded-lg', className)}>{content}</span>; }

interface MultiplicationBoardDecisionState { concealActiveColumn: boolean; concealCarryOperation: boolean; productValidated: boolean; totalValidated: boolean; rowOpened: boolean }

function UnifiedMathBoard({ engine, event, expression, revealCheckpoint, checkpointTarget, decisionState, columnChoice, multiplicationMethod }: { engine: PrototypeEngine; event: PrototypeEvent; expression: string; revealCheckpoint: boolean; checkpointTarget?: MultiplicationCheckpoint['target']; decisionState?: MultiplicationBoardDecisionState; columnChoice?: BoardColumnChoice; multiplicationMethod?: 'tables' | 'groups' }) {
  if (engine.operation === 'division') {
    const stepIndex = event.kind === 'calculation' ? event.stepIndex : event.kind === 'complete' ? engine.steps.length - 1 : 0;
    const stage = event.kind === 'calculation' ? event.divisionStage || 'subtract' : event.kind === 'complete' ? 'complete' : 'consider';
    return <PotenceDivisionRenderer engine={engine} stepIndex={stepIndex} stage={stage} />;
  }
  if (engine.operation === 'multiplication') {
    const boardEvent = event.kind === 'calculation'
      ? {
        kind: 'calculation' as const,
        stepIndex: event.stepIndex,
        revealCheckpointAnswer: revealCheckpoint,
        concealIncomingCarry: checkpointTarget === 'incoming-carry',
        concealActivePlaceValue: checkpointTarget === 'place-value',
        ...decisionState,
      }
      : event.kind === 'sum'
        ? { kind: 'sum' as const, stepIndex: event.stepIndex, revealCheckpointAnswer: revealCheckpoint, ...decisionState }
        : event.kind === 'complete'
          ? { kind: 'complete' as const }
          : { kind: 'intro' as const };
    return <UnifiedMultiplicationMathBoard engine={engine.multiplication} event={boardEvent} expression={expression} columnChoice={columnChoice} method={multiplicationMethod} />;
  }
  const leftDigits = String(engine.left).split('').map(Number).reverse();
  const rightDigits = String(engine.right).split('').map(Number).reverse();
  const rawSteps = engine.steps as ColumnArithmeticStep[];
  const visibleCount = event.kind === 'calculation' ? event.stepIndex + (revealCheckpoint ? 1 : 0) : event.kind === 'intro' ? 0 : rawSteps.length;
  const visibleSteps = rawSteps.slice(0, Math.min(visibleCount, rawSteps.length));
  const columns = Math.max(leftDigits.length, rightDigits.length, rawSteps.length + 1, Object.keys(engine.resultDigits).length, 3);
  const gridStyle = { gridTemplateColumns: `2.25rem repeat(${columns}, minmax(2.5rem, 3.5rem))` };
  const active = event.kind === 'calculation' ? rawSteps[Math.min(event.stepIndex, rawSteps.length - 1)] : null;
  const activeColumnStep = event.kind === 'calculation' ? engine.steps[event.stepIndex] ?? null : null;
  const activeColumn = activeColumnStep?.column;
  const carryMap = new Map<number, number>();
  if (engine.operation === 'addition') visibleSteps.forEach(step => { if (step.outgoing > 0) carryMap.set(step.column + 1, step.outgoing); });
  const resultDigits: Record<number, number> = {};
  visibleSteps.forEach(step => { resultDigits[step.column] = step.writtenDigit; });
  const partialRows = [{ row: 0, digits: resultDigits }];
  const operator = engine.operation === 'addition' ? '+' : '−';

  return <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner dark:border-sky-900 dark:bg-sky-950/30" data-testid="unified-math-board"><div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200"><span>{event.kind === 'sum' ? 'Addition des produits' : active ? 'Calcul de la colonne active' : event.kind === 'complete' ? 'Calcul terminé' : 'Préparation'}</span><span>{expression}</span></div><div className="mx-auto max-w-sm overflow-hidden rounded-xl bg-white px-3 py-5 shadow-sm dark:bg-slate-950 sm:px-5">
    <div className="grid gap-1 text-center font-mono text-sm font-bold text-slate-600 dark:text-slate-300" style={gridStyle} data-testid="carry-row"><span />{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const value = carryMap.get(position); return cell(position, value ?? '', value && activeColumn === position ? 'bg-amber-100 text-amber-900' : ''); })}</div>
    <div className="grid gap-1 text-center font-mono text-2xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} data-testid="multiplicand-row"><span />{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const digit = leftDigits[position]; return cell(position, digit ?? '', activeColumn === position ? 'bg-amber-100 text-amber-950' : '', activeColumn === position); })}</div>
    <div className="grid gap-1 text-center font-mono text-2xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} data-testid="multiplier-row"><span className="text-xl font-sans font-normal text-slate-500">{operator}</span>{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const digit = rightDigits[position]; return cell(position, digit ?? '', activeColumn === position ? 'bg-amber-100 text-amber-950' : '', activeColumn === position); })}</div>
    <div className="my-2 border-t-2 border-slate-400 dark:border-slate-600" />
    <div className="space-y-1" data-testid="partial-products">{partialRows.map(row => <div className="grid gap-1 text-center font-mono text-xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} key={row.row} data-testid={`partial-product-${row.row}`}><span className="text-xs font-sans text-slate-400">{row.row > 0 ? '+' : ''}</span>{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const isCurrent = activeColumnStep?.column === position; return cell(position, row.digits[position] ?? '', isCurrent ? 'bg-emerald-100 text-emerald-900' : ''); })}</div>)}</div>
    {event.kind === 'complete' && <p className="mt-3 text-center text-sm font-medium text-emerald-800 dark:text-emerald-200">{expression} = {engine.result}</p>}
  </div></div>;
}

export function UnifiedExplainSessionCore({ initialExpression = '33 × 4', studentContext, originalHomeworkText, originalHomeworkAttempt, onRetryOriginal, onClose, preloadedArtifact, resolvedArtifactMetadata, evidenceMode = 'live', initialAssistanceMode, reviewMode = false }: UnifiedExplainSessionProps & { preloadedArtifact?: UnifiedTeachingArtifact | null; resolvedArtifactMetadata?: UnifiedArtifactLibraryMetadata | null }) {
  const demoMode = !studentContext;
  const [selectedExpression, setSelectedExpression] = useState<string>(initialExpression);
  const [eventIndex, setEventIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoPlaying, setAutoPlaying] = useState(true);
  const [answer, setAnswer] = useState('');
  const [checkpointAwaitingContinue, setCheckpointAwaitingContinue] = useState<MultiplicationCheckpoint | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [visualAssistanceTarget, setVisualAssistanceTarget] = useState<HTMLElement | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastIncorrectResponse, setLastIncorrectResponse] = useState<{ checkpointId: string; answer: string } | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [triedOptions, setTriedOptions] = useState<string[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [guided, setGuided] = useState(false);
  const [demonstrationRevealed, setDemonstrationRevealed] = useState(false);
  const [increaseSupportAfterCheckpoint, setIncreaseSupportAfterCheckpoint] = useState(false);
  const [eventAssistance, setEventAssistance] = useState<Record<number, MultiplicationAssistanceMode>>({});
  // Kinds of decision the learner found difficult: guided support asks them again wherever they apply.
  const [decisionDifficulties, setDecisionDifficulties] = useState<MultiplicationCheckpointTarget[]>([]);
  const [eventFocus, setEventFocus] = useState<Record<number, MultiplicationCheckpointTarget[]>>({});
  const [unaidedDecisions, setUnaidedDecisions] = useState<MultiplicationCheckpointTarget[]>([]);
  const [showMultiplicationAssistance, setShowMultiplicationAssistance] = useState(false);
  const [suggestedMultiplicationAssistance, setSuggestedMultiplicationAssistance] = useState<MultiplicationAssistanceChoice | undefined>();
  const guidedDemonstrationRef = useRef<HTMLButtonElement | null>(null);
  const answerInputRef = useRef<HTMLInputElement | null>(null);
  const sessionRootRef = useRef<HTMLElement | null>(null);
  const [assistanceMode, setAssistanceMode] = useState<MultiplicationAssistanceMode>(initialAssistanceMode ?? 'guided');
  const [assistanceReady, setAssistanceReady] = useState(!studentContext || evidenceMode === 'synthetic');
  const [completedCheckpoints, setCompletedCheckpoints] = useState<Set<string>>(() => new Set());
  const [transferStarted, setTransferStarted] = useState(false);
  const [transferAnswer, setTransferAnswer] = useState('');
  const [transferFeedback, setTransferFeedback] = useState<string | null>(null);
  const [transferSucceeded, setTransferSucceeded] = useState(false);
  const [transferAttempts, setTransferAttempts] = useState(0);
  const [transferHints, setTransferHints] = useState(0);
  const [transferHelpShown, setTransferHelpShown] = useState(false);
  const [excludedTransferExpressions, setExcludedTransferExpressions] = useState<string[]>([]);
  const [successfulCheckpointStreak, setSuccessfulCheckpointStreak] = useState(0);
  const sessionIdRef = useRef(createLearningSessionId());
  const emittedEvidenceRef = useRef(new Set<string>());
  const evidenceOrdinalRef = useRef(new Map<string, number>());
  const nextEvidenceKey = (key: string) => {
    const next = (evidenceOrdinalRef.current.get(key) ?? 0) + 1;
    evidenceOrdinalRef.current.set(key, next);
    return `${key}:${next}`;
  };
  const [divisionGrade, setDivisionGrade] = useState<'CM1' | 'CM2'>(studentContext?.grade === 'CM1' ? 'CM1' : 'CM2');
  const [independent, setIndependent] = useState(false);
  const [methodHelp, setMethodHelp] = useState(false);
  const parsed = parsePrototypeExpression(selectedExpression);
  const engine = useMemo(() => buildPrototypeEngine(parsed.operation, parsed.left, parsed.right), [parsed.operation, parsed.left, parsed.right]);
  const events = useMemo(() => buildEvents(engine), [engine]);
  const event = events[Math.min(eventIndex, events.length - 1)];
  const isDivision = engine.operation === 'division';
  const multiplicationEngine = engine.operation === 'multiplication' ? engine.multiplication : null;
  // Curriculum-linked evidence is only valid when both IDs were resolved from
  // the learner's current applicable curriculum. Deterministic tutoring can
  // still proceed without writing unscoped mastery/evidence records.
  const liveEvidenceEnabled = Boolean(studentContext && evidenceMode === 'live' && studentContext.topicId && studentContext.objectiveId);
  const evidenceLearnerId = studentContext?.learnerId;
  const evidenceTopicId = studentContext?.topicId;
  const evidenceObjectiveId = studentContext?.objectiveId;
  const emitLearningEvidence = useCallback((
    key: string,
    eventKind: Parameters<typeof recordLearningEvidence>[0]['eventKind'],
    evidenceClass: Parameters<typeof recordLearningEvidence>[0]['evidenceClass'],
    activityId?: string,
    metadata: Record<string, unknown> = {},
  ) => {
    // Synthetic preview sessions write nothing; the last classification stays readable on the page for acceptance checks.
    if (evidenceMode === 'synthetic' && sessionRootRef.current) sessionRootRef.current.dataset.syntheticEvidence = [eventKind, evidenceClass, metadata.evidenceFacet ?? ''].join(':');
    if (!liveEvidenceEnabled || !studentContext?.learnerId || emittedEvidenceRef.current.has(key)) return;
    emittedEvidenceRef.current.add(key);
    void recordLearningEvidence({
      studentId: studentContext.learnerId,
      topicId: studentContext.topicId,
      sessionId: sessionIdRef.current,
      activityId,
      objectiveIds: studentContext.objectiveId ? [studentContext.objectiveId] : undefined,
      eventKind,
      evidenceClass,
      dedupeKey: `${sessionIdRef.current}:${key}`,
      metadata: { activityKind: 'unified-explain', ...metadata },
    });
  }, [liveEvidenceEnabled, evidenceMode, studentContext?.learnerId, studentContext?.topicId, studentContext?.objectiveId]);
  useEffect(() => {
    let active = true;
    if (!evidenceLearnerId || evidenceMode === 'synthetic') {
      setAssistanceMode(initialAssistanceMode ?? 'guided');
      setAssistanceReady(true);
      return () => { active = false; };
    }
    if (!evidenceTopicId || !evidenceObjectiveId) {
      setAssistanceMode('guided');
      setAssistanceReady(true);
      return () => { active = false; };
    }
    setAssistanceReady(false);
    const fallback = window.setTimeout(() => {
      if (active) { setAssistanceMode('guided'); setAssistanceReady(true); }
    }, 2500);
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    void Promise.all([
      getObjectiveMasterySnapshot(evidenceLearnerId, evidenceTopicId, evidenceObjectiveId),
      getLearningEvidenceSummary(evidenceLearnerId, evidenceTopicId, { objectiveId: evidenceObjectiveId, since }),
    ]).then(([mastery, evidence]) => {
      if (!active) return;
      window.clearTimeout(fallback);
      setAssistanceMode(chooseInitialMultiplicationAssistance({
        masteryStatus: mastery?.status,
        masteryPercent: mastery?.scorePercent,
        evidenceAvailable: evidence.availability === 'available',
        unresolvedRecent: evidence.unresolvedObjectiveIds.includes(evidenceObjectiveId),
        recentIncorrect: evidence.counts.incorrect,
        recentHints: evidence.counts.hint,
        independentEvidence: evidence.independentObjectiveIds.includes(evidenceObjectiveId),
        transferEvidence: evidence.transferObjectiveIds.includes(evidenceObjectiveId),
      }));
      setAssistanceReady(true);
    }).catch(() => {
      if (!active) return;
      window.clearTimeout(fallback);
      setAssistanceMode('guided');
      setAssistanceReady(true);
    });
    return () => { active = false; window.clearTimeout(fallback); };
  }, [evidenceLearnerId, evidenceTopicId, evidenceObjectiveId, evidenceMode, initialAssistanceMode]);
  useEffect(() => {
    if (liveEvidenceEnabled && studentContext?.objectiveId) emitLearningEvidence('exposure', 'concept_exposure', 'exposure', `unified-explain:${selectedExpression}`, { total: 1 });
  }, [liveEvidenceEnabled, studentContext?.objectiveId, selectedExpression, emitLearningEvidence]);
  const multiplicationStep = engine.operation === 'multiplication' && event.kind === 'calculation' ? engine.multiplication.digitSteps[event.stepIndex] ?? null : null;
  const columnStep = (engine.operation === 'addition' || engine.operation === 'subtraction') && event.kind === 'calculation' ? engine.steps[event.stepIndex] ?? null : null;
  const divisionStep = engine.operation === 'division' && event.kind === 'calculation' ? engine.steps[event.stepIndex] ?? null : null;
  // A column keeps the level of support it was started with; a change of support applies from the next column,
  // so a learner is never asked again for a step that was already validated.
  const eventAssistanceMode = eventAssistance[eventIndex] ?? assistanceMode;
  const eventFocusTargets = eventFocus[eventIndex] ?? decisionDifficulties;
  const lockEventAssistance = () => {
    setEventAssistance(current => current[eventIndex] ? current : { ...current, [eventIndex]: assistanceMode });
    setEventFocus(current => current[eventIndex] ? current : { ...current, [eventIndex]: decisionDifficulties });
  };
  /** Recorded for the following columns; the current column keeps the journey it started with. */
  const noteDecisionDifficulty = (target: MultiplicationCheckpointTarget) => {
    lockEventAssistance();
    setDecisionDifficulties(current => current.includes(target) ? current : [...current, target]);
  };
  // The actual linked objective takes precedence. A missing objective uses a
  // conservative presentation default without claiming curriculum verification.
  const multiplicationMethod = studentContext ? resolveMultiplicationMethod(studentContext) : 'groups';
  const useMultiplicationTables = multiplicationMethod === 'tables';
  const allMultiplicationCheckpoints = useMemo(() => multiplicationEngine ? buildMultiplicationCheckpoints(multiplicationEngine, eventAssistanceMode, { focus: eventFocusTargets, method: multiplicationMethod }) : [], [multiplicationEngine, eventAssistanceMode, eventFocusTargets, multiplicationMethod]);
  const currentMultiplicationCheckpoints = allMultiplicationCheckpoints.filter(checkpoint =>
    (event.kind === 'calculation' && checkpoint.eventKind === 'calculation' && checkpoint.stepIndex === event.stepIndex) ||
    (event.kind === 'sum' && checkpoint.eventKind === 'sum' && checkpoint.stepIndex === event.stepIndex));
  const nextMultiplicationCheckpoint = currentMultiplicationCheckpoints.find(checkpoint => !completedCheckpoints.has(checkpoint.id)) ?? null;
  const pendingMultiplicationCheckpoint = checkpointAwaitingContinue ?? nextMultiplicationCheckpoint;
  const hasPendingMultiplicationCheckpoint = pendingMultiplicationCheckpoint !== null;
  const completedInCurrentEvent = currentMultiplicationCheckpoints.filter(checkpoint => completedCheckpoints.has(checkpoint.id)).length;
  // Decision-based journey: the board only reacts to what the learner has validated.
  const pendingDecision = pendingMultiplicationCheckpoint?.kind === 'decision' ? pendingMultiplicationCheckpoint : null;
  const checkpointResolved = (candidate: MultiplicationCheckpoint) => completedCheckpoints.has(candidate.id) || (demonstrationRevealed && pendingMultiplicationCheckpoint?.id === candidate.id);
  const unresolvedTargets = new Set(currentMultiplicationCheckpoints.filter(candidate => !checkpointResolved(candidate)).map(candidate => candidate.target));
  const multiplicationBoardRevealed = currentMultiplicationCheckpoints.filter(candidate => candidate.revealStage !== 'after-write').every(checkpointResolved);
  const eventHasDecision = currentMultiplicationCheckpoints.some(candidate => candidate.kind === 'decision');
  const boardDecisionState: MultiplicationBoardDecisionState = {
    concealActiveColumn: unresolvedTargets.has('decision-start-column') || unresolvedTargets.has('decision-next-step'),
    concealCarryOperation: unresolvedTargets.has('decision-missing-operation'),
    productValidated: currentMultiplicationCheckpoints.some(candidate => (candidate.target === 'multiplication-fact' || candidate.target === 'addition-fact') && checkpointResolved(candidate)),
    totalValidated: currentMultiplicationCheckpoints.some(candidate => (candidate.target === 'intermediate' || candidate.target === 'carry-sum' || candidate.target === 'addition-total') && checkpointResolved(candidate)),
    rowOpened: currentMultiplicationCheckpoints.some(candidate => candidate.target === 'decision-row-shift' && checkpointResolved(candidate)),
  };
  const transferTask = multiplicationEngine ? chooseMultiplicationTransfer(multiplicationEngine, originalHomeworkText, excludedTransferExpressions) : null;
  const adaptivePolicy = studentContext ? resolveAdaptiveTeachingPolicy(studentContext, assistanceMode) : null;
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
    adaptiveApproach: adaptivePolicy?.approach,
    difficulty: methodHelp ? 'method' as const : undefined,
  };
  const checkpoint = engine.operation === 'multiplication'
    ? Boolean(pendingMultiplicationCheckpoint)
    : isCheckpoint(engine, event) && !(isDivision && independent);
  const checkpointRevealed = engine.operation === 'multiplication'
    ? !pendingMultiplicationCheckpoint || demonstrationRevealed || checkpointAwaitingContinue !== null
    : isCorrectFeedback(feedback);
  const expected = pendingMultiplicationCheckpoint?.expectedAnswer ?? divisionStep?.quotientDigit ?? multiplicationStep?.intermediate ?? columnStep?.intermediate ?? 0;
  const canAdvance = !paused && (!checkpoint || checkpointRevealed);
  const divisionStage = event.kind === 'calculation' ? event.divisionStage : undefined;
  const learnerArtifactMetadata = resolvedArtifactMetadata ?? null;
  const originalExpression = originalHomeworkText ? extractExpressionFromText(originalHomeworkText) : null;
  const candidateArtifact = preloadedArtifact ?? (!studentContext && selectedExpression === externalMultiplicationArtifact.canonicalExample.expression ? externalMultiplicationArtifact : null);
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
  const candidateEvent = artifactUsable && candidateArtifact ? getUnifiedTeachingArtifactEvent(candidateArtifact, authoredEventRef) : null;
  const authoredEvent = multiplicationEngine && studentContext?.topicId && studentContext.objectiveId && useMultiplicationTables && hasGroupBasedMultiplicationCopy(candidateEvent) ? null : candidateEvent;
  // Authored text was written for a single calculation per column. While the learner still has
  // decisions to make on this column it could announce them, so it waits until the board has reacted.
  // Its question, hints and remediation still belong to the column's own calculation.
  const authoredCalculationApplies = artifactUsable && pendingMultiplicationCheckpoint?.target === 'intermediate' && pendingMultiplicationCheckpoint.id === currentMultiplicationCheckpoints.find(candidate => candidate.kind !== 'decision')?.id;
  const authoredCheckpointApplies = authoredCalculationApplies && !eventHasDecision;
  let stepNarration: StepNarration | null = null;
  if (multiplicationStep) stepNarration = narrateMultiplicationDigit(multiplicationStep);
  else if (event.kind === 'sum' && engine.operation === 'multiplication') {
    const sumStep = engine.multiplication.additionSteps[event.stepIndex];
    if (sumStep) stepNarration = narrateMultiplicationSum(sumStep);
  } else if (columnStep && (engine.operation === 'addition' || engine.operation === 'subtraction')) {
    stepNarration = narrateColumnOperation(engine.operation, columnStep);
  }
  // Teacher dialogue derived from the validated engine step of the pending checkpoint.
  const journeyDialogue = pendingMultiplicationCheckpoint?.dialogue ?? null;
  const dialogueDigitStep = !journeyDialogue && pendingMultiplicationCheckpoint?.target === 'intermediate' ? pendingMultiplicationCheckpoint.digitStep ?? null : null;
  const dialogueSumStep = pendingMultiplicationCheckpoint?.target === 'addition-total' ? pendingMultiplicationCheckpoint.sumStep ?? null : null;
  const dialogueContext = {
    multiRow: (multiplicationEngine?.multiplierDigits.length ?? 1) > 1,
    lastInRow: Boolean(dialogueDigitStep && multiplicationEngine && !multiplicationEngine.digitSteps.some(candidate => candidate.row === dialogueDigitStep.row && candidate.multiplicandColumn > dialogueDigitStep.multiplicandColumn)),
  };
  const checkpointAnswered = checkpointAwaitingContinue !== null;
  const dialogueTeacherLine = journeyDialogue
    ? checkpointAnswered ? journeyDialogue.afterLine ?? journeyDialogue.situation : journeyDialogue.situation
    : dialogueDigitStep
    ? checkpointAnswered ? multiplicationWriteAction(dialogueDigitStep, dialogueContext) : multiplicationLead(dialogueDigitStep, dialogueContext)
    : dialogueSumStep
      ? checkpointAnswered ? sumWriteAction(dialogueSumStep) : sumLead(dialogueSumStep)
      : null;
  const columnOperation = engine.operation === 'addition' || engine.operation === 'subtraction' ? engine.operation : null;
  const dialogueColumnStep = columnOperation ? columnStep : null;
  const columnEngine = engine.operation === 'addition' || engine.operation === 'subtraction' ? engine : { left: engine.left, steps: [] };
  const dialogueInstruction = journeyDialogue ? pendingMultiplicationCheckpoint?.question ?? null : dialogueDigitStep ? multiplicationInstruction(dialogueDigitStep) : dialogueSumStep ? sumInstruction(dialogueSumStep) : dialogueColumnStep && columnOperation ? columnInstruction(columnOperation, dialogueColumnStep) : null;
  const dialogueExpression = journeyDialogue ? journeyDialogue.expression ?? null : dialogueDigitStep ? multiplicationExpression(dialogueDigitStep) : dialogueSumStep ? sumExpression(dialogueSumStep) : dialogueColumnStep && columnOperation && checkpoint ? columnExpression(columnOperation, dialogueColumnStep) : null;
  // Addition and subtraction: the teacher points, the learner acts, then the teacher says what is written.
  const columnTeacherLine = dialogueColumnStep && columnOperation
    ? checkpoint
      ? checkpointRevealed ? columnWriteAction(columnOperation, dialogueColumnStep) : columnLead(columnOperation, dialogueColumnStep, columnEngine)
      : columnDemonstration(columnOperation, dialogueColumnStep, columnEngine)
    : null;
  const activePlace = multiplicationStep ? ['unités', 'dizaines', 'centaines', 'milliers', 'dizaines de milliers'][multiplicationStep.multiplicandColumn] ?? 'unités' : null;
  const title = transferStarted && transferTask ? 'À toi de transférer la méthode' : pendingDecision && checkpointAwaitingContinue === null && !demonstrationRevealed ? 'À toi de décider' : event.kind === 'intro' ? 'Regardons un exemple différent' : event.kind === 'complete' ? 'Méthode terminée' : event.kind === 'sum' ? 'Additionnons les produits partiels' : engine.operation === 'division' ? divisionStage === 'consider' ? 'Réunissons les chiffres nécessaires' : divisionStage === 'bring-down' ? 'Abaisser le chiffre suivant' : divisionStage === 'checkpoint' ? 'À toi de trouver le quotient' : 'Construisons la division' : activePlace ? (multiplicationStep && multiplicationStep.multiplicandColumn > 0 ? `Passons aux ${activePlace}` : `Commençons par les ${activePlace}`) : engine.operation === 'addition' ? 'Additionnons les nombres' : 'Soustrayons les nombres';
  const arithmeticOperation = engine.operation === 'multiplication' || engine.operation === 'addition' || engine.operation === 'subtraction' ? engine.operation : null;
  const selfPacedIntro = Boolean(studentContext && event.kind === 'intro');
  const attemptExpression = originalHomeworkAttempt ? extractExpressionFromText(originalHomeworkAttempt.question) : null;
  const originalFeedback = selfPacedIntro && studentContext?.language === 'fr' && originalExpression && attemptExpression === originalExpression && selectedExpression !== originalExpression
    ? originalMultiplicationFeedback(originalExpression, originalHomeworkAttempt?.answer, useMultiplicationTables) : undefined;
  const explanation = transferStarted && transferTask
    ? 'Tu as vu comment multiplier chiffre par chiffre en respectant les colonnes. À toi d’utiliser la même méthode sur un nouvel exemple, sans regarder son résultat.'
    : isDivision
    ? teachDivision(engine, divisionStage ?? (event.kind === 'complete' ? 'complete' : 'intro'), divisionStep, divisionContext)
    : pendingMultiplicationCheckpoint
      ? (authoredCheckpointApplies && authoredEvent?.explanation && (checkpointRevealed || authoredEvent.question)
        ? authoredEvent.explanation
        : dialogueTeacherLine ?? pendingMultiplicationCheckpoint.guidance)
      : authoredEvent?.explanation ?? (selfPacedIntro && multiplicationEngine ? multiplicationConceptIntro(engine.left, engine.right, studentContext?.grade, assistanceMode, studentContext) : null) ?? columnTeacherLine ?? (checkpoint && !checkpointRevealed && stepNarration?.checkpointExplanation
      ? stepNarration.checkpointExplanation
      : event.kind === 'intro' && arithmeticOperation
      ? adaptivePolicy && (arithmeticOperation === 'addition' || arithmeticOperation === 'subtraction') ? adaptiveColumnIntro(arithmeticOperation, engine.left, engine.right, adaptivePolicy.approach) : narrateArithmeticIntro(selectedExpression, arithmeticOperation)
      : event.kind === 'complete' && arithmeticOperation
        ? `${multiplicationEngine ? `${multiplicationCompletionPraise(multiplicationEngine.digitSteps)} ` : engine.operation === 'addition' || engine.operation === 'subtraction' ? `${columnCompletionPraise(engine.operation, engine.steps)} ` : ''}${narrateArithmeticCompletion(selectedExpression, engine.result, arithmeticOperation)}`
        : stepNarration?.explanation ?? '');
  // The provenance label describes the sentence actually shown: while the learner's decisions
  // drive a column the teacher line is generated from the engine, not taken from the approved artifact.
  const authoredExplanationShown = !(transferStarted && transferTask) && !isDivision && Boolean(authoredEvent?.explanation)
    && (pendingMultiplicationCheckpoint ? Boolean(authoredCheckpointApplies && (checkpointRevealed || authoredEvent?.question)) : true);
  const checkpointQuestion = isDivision && divisionStep
    ? `Combien de groupes de ${engine.right} peux-tu faire avec ${divisionStep.partialDividend} sans dépasser cette quantité ?`
    : pendingMultiplicationCheckpoint
      ? authoredCalculationApplies && authoredEvent?.question
        ? authoredEvent.question
        : dialogueInstruction ?? pendingMultiplicationCheckpoint.question
      : authoredEvent?.question ?? (dialogueColumnStep ? dialogueInstruction : null) ?? stepNarration?.question ?? '';
  const hints = isDivision && divisionStep
    ? divisionHints(divisionStep, engine.right)
    : pendingMultiplicationCheckpoint
      ? authoredCalculationApplies && authoredEvent?.hints?.length
        ? authoredEvent.hints
        : pendingMultiplicationCheckpoint.hints
      : authoredEvent?.hints ?? stepNarration?.hints ?? [];
  useEffect(() => { setAnswer(''); setFeedback(hasPendingMultiplicationCheckpoint ? null : current => isCorrectFeedback(current) ? current : null); setHintLevel(0); setTriedOptions([]); setAttempts(0); setGuided(false); setDemonstrationRevealed(false); setShowMultiplicationAssistance(false); setSuggestedMultiplicationAssistance(undefined); setKeypadOpen(false); }, [pendingMultiplicationCheckpoint?.id, hasPendingMultiplicationCheckpoint]);
  const moveTo = (index: number) => { setEventIndex(Math.max(0, Math.min(events.length - 1, index))); setPaused(false); setAutoPlaying(false); setAnswer(''); setFeedback(null); setHintLevel(0); setAttempts(0); setGuided(false); setDemonstrationRevealed(false); setShowMultiplicationAssistance(false); setSuggestedMultiplicationAssistance(undefined); setMethodHelp(false); setCheckpointAwaitingContinue(null); setKeypadOpen(false); };
  useEffect(() => { if (checkpoint) { setPaused(true); setAutoPlaying(false); } }, [checkpoint, eventIndex]);
  useEffect(() => { if (!assistanceReady || !autoPlaying || paused || checkpoint || selfPacedIntro || event.kind === 'complete') return undefined; const timer = window.setTimeout(() => { setEventIndex(index => Math.min(events.length - 1, index + 1)); }, 900); return () => window.clearTimeout(timer); }, [assistanceReady, autoPlaying, paused, checkpoint, selfPacedIntro, event.kind, eventIndex, events.length]);
  useEffect(() => {
    if (event.kind === 'complete') emitLearningEvidence('lesson-complete', 'completion_check', 'completion', `unified-explain:${selectedExpression}`, { total: events.length });
  }, [event.kind, selectedExpression, events.length, emitLearningEvidence]);
  const revealGuidedDemonstration = () => {
    if (!pendingMultiplicationCheckpoint) return;
    setShowMultiplicationAssistance(false);
    setSuggestedMultiplicationAssistance(undefined);
    setDemonstrationRevealed(true);
    emitLearningEvidence(`${pendingMultiplicationCheckpoint.id}:demonstration`, 'demonstration_viewed', 'demonstration', pendingMultiplicationCheckpoint.id, { attempts, hintsUsed: hintLevel });
  };
  const continueAfterDemonstration = () => {
    if (!pendingMultiplicationCheckpoint) return;
    setCompletedCheckpoints(current => new Set(current).add(pendingMultiplicationCheckpoint.id));
    lockEventAssistance();
    emitLearningEvidence(`${pendingMultiplicationCheckpoint.id}:demonstration-complete`, 'guided_completion', 'guided', pendingMultiplicationCheckpoint.id, { attempts, hintsUsed: hintLevel });
    setAssistanceMode('intensive');
    setSuccessfulCheckpointStreak(0);
    setCheckpointAwaitingContinue(null);
    setAnswer('');
    setHintLevel(0);
    setTriedOptions([]);
    setAttempts(0);
    setKeypadOpen(false);
    setDemonstrationRevealed(false);
    setShowMultiplicationAssistance(false);
    setSuggestedMultiplicationAssistance(undefined);
    setGuided(false);
    setFeedback('Tu as vu la démonstration. Essaie maintenant la prochaine petite étape.');
    setPaused(false);
  };
  const submitAnswer = () => {
    const input = normalizeCheckpointAnswer(answer);
    if (input === normalizeCheckpointAnswer(String(expected))) {
      const consequence = pendingMultiplicationCheckpoint?.dialogue
        ? pendingMultiplicationCheckpoint.dialogue.success
        : pendingMultiplicationCheckpoint?.target === 'intermediate' && pendingMultiplicationCheckpoint.digitStep
        ? multiplicationConsequence(pendingMultiplicationCheckpoint.digitStep)
        : pendingMultiplicationCheckpoint?.target === 'addition-total' && pendingMultiplicationCheckpoint.sumStep
          ? sumConsequence(pendingMultiplicationCheckpoint.sumStep)
          : null;
      setFeedback(consequence ?? (engine.operation === 'division' && divisionStep
        ? divisionConsequence(divisionStep, engine.right)
        : columnStep && (engine.operation === 'addition' || engine.operation === 'subtraction')
          ? columnConsequence(engine.operation, columnStep)
          : `Correct : ${expected}. On peut continuer.`));
      setPaused(false);
      if (pendingMultiplicationCheckpoint) {
        setCheckpointAwaitingContinue(pendingMultiplicationCheckpoint);
        setCompletedCheckpoints(current => new Set(current).add(pendingMultiplicationCheckpoint.id));
        lockEventAssistance();
        const checkpointKind = pendingMultiplicationCheckpoint.kind ?? 'calculation';
        const responseEvidence = classifyCheckpointEvidence({ kind: checkpointKind, previousIncorrectAttempts: attempts, hintsUsed: hintLevel, demonstrationViewed: demonstrationRevealed, guidedSupportUsed: guided });
        const supported = responseEvidence.assisted;
        emitLearningEvidence(
          `${pendingMultiplicationCheckpoint.id}:success`,
          responseEvidence.eventKind,
          responseEvidence.evidenceClass,
          pendingMultiplicationCheckpoint.id,
          { attempts: attempts + 1, hintsUsed: hintLevel, wasCorrect: true, evidenceFacet: responseEvidence.facet, checkpointTarget: pendingMultiplicationCheckpoint.target, assistanceMode },
        );
        if (!supported) {
          // Correct calculations do not show that the learner can choose the steps, and choosing among
          // options is not mastery either: support is reduced only when both facets were shown unaided.
          const nextStreak = successfulCheckpointStreak + (checkpointKind === 'decision' ? 0 : 1);
          const nextUnaidedDecisions = checkpointKind === 'decision' ? [...unaidedDecisions, pendingMultiplicationCheckpoint.target] : unaidedDecisions;
          setSuccessfulCheckpointStreak(nextStreak);
          setUnaidedDecisions(nextUnaidedDecisions);
          const remainingInEvent = currentMultiplicationCheckpoints.filter(checkpoint => checkpoint.id !== pendingMultiplicationCheckpoint.id && !completedCheckpoints.has(checkpoint.id)).length;
          if (remainingInEvent === 0 && multiplicationEngine && shouldReduceSupport({
            mode: assistanceMode, calculationStreak: nextStreak, unaidedDecisions: nextUnaidedDecisions.length, decisionDifficulties: decisionDifficulties.length,
            untriedDecisionKinds: untriedDecisionKindsAfter(multiplicationEngine, { eventKind: pendingMultiplicationCheckpoint.eventKind, stepIndex: pendingMultiplicationCheckpoint.stepIndex }, nextUnaidedDecisions, { focus: decisionDifficulties }).length,
          })) setAssistanceMode(decreaseMultiplicationAssistance(assistanceMode));
        } else {
          setSuccessfulCheckpointStreak(0);
          if (checkpointKind === 'decision') noteDecisionDifficulty(pendingMultiplicationCheckpoint.target);
        }
        if (guided || increaseSupportAfterCheckpoint) {
          setAssistanceMode('intensive');
          setIncreaseSupportAfterCheckpoint(false);
        }
      }
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    if (pendingMultiplicationCheckpoint) {
      setLastIncorrectResponse({ checkpointId: pendingMultiplicationCheckpoint.id, answer });
      const authoredRemediationApplies = authoredCalculationApplies;
      const numericGuess = Number(input);
      const authoredFeedback = authoredRemediationApplies && Number.isFinite(numericGuess)
        ? numericGuess < Number(expected) ? authoredEvent?.remediation?.tooLow : numericGuess > Number(expected) ? authoredEvent?.remediation?.tooHigh : undefined
        : undefined;
      setFeedback(authoredFeedback ?? checkpointFeedback(pendingMultiplicationCheckpoint, answer, useMultiplicationTables));
      setSuccessfulCheckpointStreak(0);
      emitLearningEvidence(nextEvidenceKey(`${pendingMultiplicationCheckpoint.id}:incorrect`), 'incorrect_attempt', 'incorrect', pendingMultiplicationCheckpoint.id, { attempts: nextAttempts, wasCorrect: false, evidenceFacet: pendingMultiplicationCheckpoint.kind === 'decision' ? 'procedural_decision' : 'numerical_calculation', checkpointTarget: pendingMultiplicationCheckpoint.target });
      if (nextAttempts >= 2) setGuided(true);
      if (pendingMultiplicationCheckpoint.kind === 'decision') {
        noteDecisionDifficulty(pendingMultiplicationCheckpoint.target);
        // The option stays visible but cannot be chosen twice; the learner decides again.
        const nextTried = [...triedOptions, answer];
        setTriedOptions(nextTried);
        setAnswer('');
        // Every distractor was tried: the last option would be found by elimination, not by reasoning.
        // The step is explained instead and counts as guided, never as a successful decision.
        const exhausted = pendingMultiplicationCheckpoint.decision?.options.every(option => option.id === pendingMultiplicationCheckpoint.expectedAnswer || nextTried.includes(option.id));
        if (exhausted) {
          setFeedback(DECISION_EXHAUSTED_FEEDBACK);
          setShowMultiplicationAssistance(false);
          setDemonstrationRevealed(true);
          emitLearningEvidence(`${pendingMultiplicationCheckpoint.id}:demonstration`, 'demonstration_viewed', 'demonstration', pendingMultiplicationCheckpoint.id, { attempts: nextAttempts, hintsUsed: hintLevel, reason: 'choices_exhausted', evidenceFacet: 'procedural_decision' });
          return;
        }
        // Repeated difficulty on how to write a total: the place-value exchange is offered on the board.
        if (nextAttempts >= 2 && pendingMultiplicationCheckpoint.target === 'decision-write-result' && pendingMultiplicationCheckpoint.digitStep) {
          setShowMultiplicationAssistance(true);
          setSuggestedMultiplicationAssistance(undefined);
        }
        return;
      }
      const missedIncomingCarry = pendingMultiplicationCheckpoint.target === 'intermediate'
        && Boolean(pendingMultiplicationCheckpoint.digitStep?.incomingCarry)
        && numericGuess === pendingMultiplicationCheckpoint.digitStep!.multiplicandDigit * pendingMultiplicationCheckpoint.digitStep!.multiplierDigit;
      const sumStep = pendingMultiplicationCheckpoint.sumStep;
      const missedSumCarry = pendingMultiplicationCheckpoint.target === 'addition-total' && Boolean(sumStep?.incomingCarry) && numericGuess === sumStep!.addends.reduce((total, digit) => total + digit, 0);
      // Forgetting the carry is a procedural difficulty: the decision is asked again on later columns.
      if (missedIncomingCarry || missedSumCarry) noteDecisionDifficulty('decision-missing-operation');
      if (!pendingMultiplicationCheckpoint.digitStep) return;
      if (missedIncomingCarry) {
        setShowMultiplicationAssistance(true);
        setSuggestedMultiplicationAssistance('carry');
      } else if (nextAttempts >= 2) {
        setShowMultiplicationAssistance(true);
        setSuggestedMultiplicationAssistance(undefined);
      }
      return;
    }
    if (engine.operation === 'division' && divisionStep) {
      setFeedback(divisionFeedback(divisionStep, engine.right, /^\d$/.test(input) ? Number(input) : null, nextAttempts));
      if (nextAttempts >= 2) setMethodHelp(true);
    } else {
      const guess = Number(input);
      const numericExpected = Number(expected);
      const remediation = authoredEvent?.remediation;
      const targeted = Number.isFinite(guess) && Number.isFinite(numericExpected) && guess < numericExpected
        ? remediation?.tooLow
        : Number.isFinite(guess) && Number.isFinite(numericExpected) && guess > numericExpected
          ? remediation?.tooHigh
          : remediation?.incorrect;
      setFeedback(targeted ?? (columnStep && (engine.operation === 'addition' || engine.operation === 'subtraction') ? columnRetryFeedback(engine.operation, columnStep, input) : Number.isFinite(guess) && Number.isFinite(numericExpected) && guess < numericExpected
        ? `Le résultat est trop petit. Reprends ${checkpointQuestion.toLowerCase()}`
        : Number.isFinite(guess) && Number.isFinite(numericExpected) && guess > numericExpected
          ? `Le résultat est trop grand. Reprends ${checkpointQuestion.toLowerCase()}`
          : `Vérifie le calcul demandé : ${checkpointQuestion}`));
      if (nextAttempts >= 2) setGuided(true);
    }
  };
  const selectExpression = (expression: string) => {
    setSelectedExpression(expression);
    setIndependent(false);
    setCompletedCheckpoints(new Set());
    setEventAssistance({});
    setEventFocus({});
    setDecisionDifficulties([]);
    setUnaidedDecisions([]);
    setTransferStarted(false);
    setTransferAnswer('');
    setTransferFeedback(null);
    setTransferSucceeded(false);
    setTransferAttempts(0);
    setTransferHints(0);
    setTransferHelpShown(false);
    setExcludedTransferExpressions([]);
    setAssistanceMode(initialAssistanceMode ?? 'guided');
    setAssistanceReady(!studentContext || evidenceMode === 'synthetic');
    setSuccessfulCheckpointStreak(0);
    setCheckpointAwaitingContinue(null);
    setKeypadOpen(false);
    setOptionsOpen(false);
    setIncreaseSupportAfterCheckpoint(false);
    sessionIdRef.current = createLearningSessionId();
    emittedEvidenceRef.current.clear();
    if (expression === '1256 ÷ 12') setDivisionGrade('CM2');
    setEventIndex(0);
    setPaused(false);
    setAutoPlaying(true);
    setAnswer('');
    setFeedback(null);
    setHintLevel(0);
    setAttempts(0);
    setGuided(false);
    setDemonstrationRevealed(false);
    setMethodHelp(false);
  };
  const submitTransfer = () => {
    if (!transferTask) return;
    const value = Number(normalizeCheckpointAnswer(transferAnswer));
    const nextAttempts = transferAttempts + 1;
    setTransferAttempts(nextAttempts);
    if (value === transferTask.result) {
      const responseEvidence = classifyMultiplicationResponse({ previousIncorrectAttempts: transferAttempts, hintsUsed: transferHints, demonstrationViewed: transferHelpShown });
      const supported = responseEvidence.evidenceClass === 'assisted';
      setTransferFeedback(supported ? 'Calcul réussi avec une aide.' : 'Réussi sans aide : tu as transféré la méthode à un nouvel exemple.');
      setTransferSucceeded(true);
      emitLearningEvidence(`transfer:${transferTask.expression}:success`, 'transfer_success', supported ? 'assisted' : 'transfer', `transfer:${transferTask.expression}`, { attempts: nextAttempts, hintsUsed: transferHints, wasCorrect: true });
      return;
    }
    const feedbackText = !Number.isFinite(value)
      ? 'Entre un résultat entier pour vérifier ton calcul.'
      : value < transferTask.result
        ? 'Le résultat est trop petit. Vérifie la multiplication des dizaines et des unités.'
        : 'Le résultat est trop grand. Reprends les produits partiels et leur valeur de position.';
    setTransferFeedback(nextAttempts >= 2 ? `${feedbackText} Décompose le nombre en dizaines et unités, puis vérifie chaque produit.` : feedbackText);
    emitLearningEvidence(nextEvidenceKey(`transfer:${transferTask.expression}:incorrect`), 'incorrect_attempt', 'incorrect', `transfer:${transferTask.expression}`, { attempts: nextAttempts, wasCorrect: false });
  };
  const startAnotherTransfer = () => {
    if (transferTask) setExcludedTransferExpressions(current => [...current, transferTask.expression]);
    setTransferAnswer(''); setTransferFeedback(null); setTransferSucceeded(false); setTransferAttempts(0); setTransferHints(0); setTransferHelpShown(false);
  };

  const continueCorrectAnswer = () => {
    const completedId = checkpointAwaitingContinue?.id;
    setCheckpointAwaitingContinue(null);
    if (completedId && currentMultiplicationCheckpoints.some(item => item.id !== completedId && !completedCheckpoints.has(item.id))) {
      // Reset the outgoing checkpoint before exposing the next one in this event.
      // Its success message and input must never unlock the next checkpoint.
      setAnswer('');
      setFeedback(null);
      setHintLevel(0);
      setTriedOptions([]);
      setAttempts(0);
      setGuided(false);
      setDemonstrationRevealed(false);
      setShowMultiplicationAssistance(false);
      setSuggestedMultiplicationAssistance(undefined);
      setKeypadOpen(false);
      return;
    }
    if (eventIndex < events.length - 1) moveTo(eventIndex + 1);
  };
  const appendKeypadValue = (value: string) => setAnswer(current => `${current}${value}`);
  const deleteKeypadValue = () => setAnswer(current => current.slice(0, -1));

  useEffect(() => {
    const updateViewport = () => {
      const height = window.visualViewport?.height ?? window.innerHeight;
      sessionRootRef.current?.style.setProperty('--unified-visual-height', `${height}px`);
    };
    updateViewport();
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.visualViewport?.removeEventListener('resize', updateViewport);
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  const checkpointCorrect = isCorrectFeedback(feedback);
  const checkpointCanContinue = multiplicationEngine ? checkpointAwaitingContinue !== null : checkpointCorrect;
  const checkpointExpression = dialogueExpression ? dialogueExpression + ' = ' + (checkpointRevealed ? expected : '?') : null;
  const presentation = derivePresentation({
    checkpointActive: checkpoint,
    checkpointResolved: checkpoint && checkpointCanContinue,
    retryFeedbackShown: checkpoint && Boolean(feedback) && !checkpointCanContinue,
    demonstrationShown: demonstrationRevealed && pendingMultiplicationCheckpoint !== null,
    eventKind: event.kind,
    eventIndex,
  });
  const CueIcon = presentation.state === 'feedback' ? (presentation.outcome === 'retry' ? HelpCircle : CheckCircle2) : presentation.state === 'progress' ? ArrowRight : presentation.state === 'interact' ? HelpCircle : Eye;
  // Direct interaction: the same answer state as the listed choices, so a decision is validated and recorded once.
  const boardColumnChoice: BoardColumnChoice | undefined = pendingDecision?.boardTargets && !checkpointCanContinue && !demonstrationRevealed && !transferStarted
    ? { options: Object.entries(pendingDecision.boardTargets.positionByOption).map(([optionId, position]) => ({ optionId, position })), selectedOptionId: answer || null, triedOptionIds: triedOptions, onSelect: setAnswer }
    : undefined;
  const replaySession = () => {
    setCompletedCheckpoints(new Set());
    setEventAssistance({});
    setEventFocus({});
    setIndependent(false);
    setCheckpointAwaitingContinue(null);
    setTransferStarted(false);
    moveTo(0);
    setAutoPlaying(true);
  };
  const submitOrContinue = () => {
    if (checkpointCorrect) continueCorrectAnswer();
    else if (transferStarted) submitTransfer();
    else submitAnswer();
  };

  return <main className={demoMode ? 'min-h-screen bg-[#F7F8FC] px-4 pb-24 pt-6 text-[#17213C] dark:bg-slate-950 dark:text-slate-100' : 'min-h-0 bg-transparent text-foreground'}>
    <PageMeta title="Stuwy Explain · Prototype unifié" description="Explication mathématique interactive et synchronisée." />
    {demoMode && !reviewMode && <div className="mx-auto max-w-5xl">
      <header className="mb-4">
        <p className="text-sm font-bold text-[#087F68]">Prototype · Stuwy Explain</p>
        <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Une seule explication, du calcul à l’essai</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#667085] dark:text-slate-300">Nous travaillons avec un exemple différent : <strong>{selectedExpression}</strong>. Le tableau et l’explication avancent ensemble.</p>
      </header>
    </div>}
    <section
      ref={sessionRootRef}
      className={cn(
        'unified-explain-session flex min-h-0 flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100',
        demoMode ? 'mx-auto h-[min(90dvh,820px)] w-full max-w-5xl rounded-2xl border border-slate-200 p-3 shadow-sm sm:p-5' : 'h-[var(--unified-visual-height,100dvh)] w-full rounded-none p-3 pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),12px)] md:mx-auto md:h-[min(90dvh,820px)] md:max-w-5xl md:rounded-2xl md:border md:border-slate-200 md:p-5 md:shadow-xl',
      )}
      data-testid={demoMode ? 'unified-explain-prototype' : 'unified-explain-tutor-session'}
      data-checkpoint={checkpoint ? 'active' : 'inactive'}
      data-decision={pendingDecision && !checkpointCanContinue ? 'true' : 'false'}
      data-assistance-mode={multiplicationEngine ? assistanceMode : undefined}
      data-presentation-state={presentation.state}
      data-presentation-outcome={presentation.outcome ?? undefined}
      data-input-active={presentation.inputActive ? 'true' : 'false'}
      data-auto-playing={autoPlaying && !paused ? 'true' : 'false'}
      data-keypad-open={keypadOpen ? 'true' : 'false'}
      data-visual-help-open={showMultiplicationAssistance ? 'true' : 'false'}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          if (optionsOpen) setOptionsOpen(false);
          else if (keypadOpen) setKeypadOpen(false);
        }
      }}
    >
      <header className="mb-2 flex shrink-0 items-center gap-2" data-testid="unified-session-header">
        {onClose && <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label="Retourner à l’exercice" onClick={onClose}><ChevronLeft className="h-5 w-5" /></Button>}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="truncate text-base font-bold sm:text-lg" data-testid="unified-lesson-title">{title}</h2>
            <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200" data-testid="unified-step-count">{eventIndex + 1}/{events.length}</span>
          </div>
          <p className="truncate text-xs text-slate-500">{demoMode ? (isDivision ? divisionGrade : metadata.grade) : studentContext?.grade} · {demoMode ? metadata.language.toUpperCase() : studentContext?.language.toUpperCase()}</p>
        </div>
        <div className="relative shrink-0">
          <Button type="button" variant="ghost" size="icon" className="h-10 w-10" aria-label="Options de l’explication" aria-haspopup="menu" aria-expanded={optionsOpen} onClick={() => setOptionsOpen(value => !value)}><MoreHorizontal className="h-5 w-5" /></Button>
          {optionsOpen && <div role="menu" aria-label="Options de l’explication" className="absolute right-0 top-11 z-30 grid min-w-52 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900" data-testid="unified-options-menu">
            <Button role="menuitem" type="button" variant="ghost" className="justify-start" onClick={() => { replaySession(); setOptionsOpen(false); }}><RotateCcw className="mr-2 h-4 w-4" />Recommencer</Button>
            <Button role="menuitem" type="button" variant="ghost" className="justify-start" disabled={eventIndex === 0} onClick={() => { moveTo(eventIndex - 1); setOptionsOpen(false); }}><ChevronLeft className="mr-2 h-4 w-4" />Étape précédente</Button>
            <Button role="menuitem" type="button" variant="ghost" className="justify-start" disabled={checkpoint || eventIndex === events.length - 1} onClick={() => { moveTo(eventIndex + 1); setOptionsOpen(false); }}>Étape suivante <ChevronRight className="ml-auto h-4 w-4" /></Button>
            {multiplicationEngine && <Button role="menuitem" type="button" variant="ghost" className="justify-start" disabled={assistanceMode === 'independent'} onClick={() => setAssistanceMode(decreaseMultiplicationAssistance(assistanceMode))}>Moins d’aide · {assistanceMode === 'guided' ? 'guidée' : 'pas à pas'}</Button>}
            {multiplicationEngine && <Button role="menuitem" type="button" variant="ghost" className="justify-start" disabled={assistanceMode === 'intensive'} onClick={() => setAssistanceMode(increaseMultiplicationAssistance(assistanceMode))}>Plus d’aide</Button>}
            <Button role="menuitem" type="button" variant="ghost" className="justify-start" onClick={() => { setAutoPlaying(value => !value); setPaused(false); setOptionsOpen(false); }}>{autoPlaying ? <Pause className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}{autoPlaying ? 'Arrêter la lecture' : 'Lecture automatique'}</Button>
            <Button role="menuitem" type="button" variant="ghost" className="justify-start" onClick={() => { setPaused(value => !value); setOptionsOpen(false); }}>{paused ? <Play className="mr-2 h-4 w-4" /> : <Pause className="mr-2 h-4 w-4" />}{paused ? 'Reprendre' : 'Mettre en pause'}</Button>
          </div>}
        </div>
      </header>

      <div className="mb-2 h-1.5 shrink-0 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-label="Progression de l’explication" aria-valuemin={0} aria-valuemax={events.length - 1} aria-valuenow={eventIndex} data-testid="unified-progress">
        <div className="h-full rounded-full bg-teal-500 transition-[width] motion-reduce:transition-none" style={{ width: ((eventIndex / Math.max(1, events.length - 1)) * 100) + '%' }} />
      </div>

      {multiplicationEngine && <div className="unified-assistance-settings mb-2 hidden shrink-0 flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-3 py-2" data-testid="multiplication-assistance-controls">
        <span className="mr-1 text-sm font-semibold" data-testid="multiplication-assistance-mode">Aide : {assistanceMode === 'independent' ? 'Autonome' : assistanceMode === 'guided' ? 'Guidée' : 'Pas à pas'}</span>
        <Button type="button" size="sm" variant="outline" disabled={assistanceMode === 'independent'} onClick={() => { setAssistanceMode(decreaseMultiplicationAssistance(assistanceMode)); setPaused(true); setAutoPlaying(false); }}>Moins d’aide</Button>
        <Button type="button" size="sm" variant="outline" disabled={assistanceMode === 'intensive'} onClick={() => { setAssistanceMode(increaseMultiplicationAssistance(assistanceMode)); setPaused(true); setAutoPlaying(false); }}>Plus d’aide</Button>
        {!assistanceReady && <span role="status" className="text-xs text-muted-foreground">Recherche du niveau de maîtrise…</span>}
      </div>}

      {demoMode && !reviewMode && <div className="mb-2 flex shrink-0 flex-wrap gap-1.5" aria-label="Choisir un exemple">{examples.map(expression => <Button key={expression} type="button" size="sm" variant={selectedExpression === expression ? 'default' : 'outline'} onClick={() => selectExpression(expression)}>{expression}</Button>)}</div>}
      {demoMode && isDivision && <div className="mb-2 flex shrink-0 flex-wrap items-center gap-2 text-sm"><label htmlFor="division-preview-grade">Profil de démonstration</label><select id="division-preview-grade" className="rounded border bg-background px-2 py-1" value={divisionGrade} onChange={event => setDivisionGrade(event.target.value === 'CM1' ? 'CM1' : 'CM2')}><option value="CM1" disabled={selectedExpression === '1256 ÷ 12'}>France · CM1</option><option value="CM2">France · CM2</option></select>{selectedExpression === '1256 ÷ 12' && <span>Approfondissement · diviseur à deux chiffres</span>}</div>}

      <div className="unified-responsive-content grid min-h-0 flex-1 gap-2 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-5" data-testid="unified-learning-layout">
        <div className="unified-teacher-column min-w-0 space-y-2 lg:space-y-4">
          <div className="unified-teacher-card rounded-xl border border-teal-100 bg-teal-50 px-3 py-2.5 dark:border-teal-900 dark:bg-teal-950/30" data-testid="unified-teacher-card">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-teal-300 bg-white px-2 py-0.5 text-[11px] font-bold text-teal-900 dark:border-teal-700 dark:bg-teal-950 dark:text-teal-100" data-testid="unified-presentation-cue"><CueIcon className="h-3.5 w-3.5" aria-hidden="true" />{presentation.cue}</span>
              <p className="min-w-0 truncate text-[11px] font-bold uppercase tracking-wide text-teal-800 dark:text-teal-200" data-testid="teaching-content-provenance">{authoredExplanationShown ? 'Explication du professeur · contenu externe validé' : 'Explication du professeur'}</p>
            </div>
            <p className="mt-1 text-base leading-6 text-slate-800 dark:text-slate-100 sm:text-lg" data-testid="unified-teacher-text" data-content-source={authoredExplanationShown ? 'external-validated' : 'engine-derived'}>{explanation}</p>
            {originalFeedback && <p className="mt-1 text-sm leading-5 text-slate-700 dark:text-slate-200" data-testid="original-homework-remediation">{originalFeedback}</p>}
            {pendingMultiplicationCheckpoint && attempts > 0 && feedback && !isCorrectFeedback(feedback) && !demonstrationRevealed && <div key={pendingMultiplicationCheckpoint.id} className="mt-1 text-sm leading-5 text-slate-700 dark:text-slate-200" data-testid="unified-concept-remediation" role="status">
              <p className="font-semibold text-teal-800 dark:text-teal-200 [@media(max-width:480px)_and_(max-height:680px)]:sr-only">Comprenons ensemble</p>
              {pendingMultiplicationCheckpoint.kind === 'decision' ? <details className="unified-decision-concept-remediation">
                <summary className="cursor-pointer font-medium text-teal-800 dark:text-teal-200">Pourquoi ?</summary>
                <p className="mt-1">{multiplicationRemediation(pendingMultiplicationCheckpoint, lastIncorrectResponse?.checkpointId === pendingMultiplicationCheckpoint.id ? lastIncorrectResponse.answer : '', useMultiplicationTables)}</p>
              </details> : <p>{multiplicationRemediation(pendingMultiplicationCheckpoint, lastIncorrectResponse?.checkpointId === pendingMultiplicationCheckpoint.id ? lastIncorrectResponse.answer : '', useMultiplicationTables)}</p>}
            </div>}
            {!pendingMultiplicationCheckpoint && authoredEvent?.visualAid && <p className="mt-1 text-sm leading-5 text-slate-700 dark:text-slate-300" data-testid="authored-visual-aid">{authoredEvent.visualAid.description}</p>}
          </div>

          {checkpoint && <div key={pendingMultiplicationCheckpoint?.id ?? 'checkpoint:' + eventIndex} className="unified-checkpoint unified-turn-enter rounded-xl border border-l-4 border-[#9FE1CB] border-l-[#12C6A0] bg-white p-3 dark:border-teal-900 dark:border-l-teal-500 dark:bg-slate-900" data-testid="unified-checkpoint" data-checkpoint-kind={pendingMultiplicationCheckpoint?.kind ?? 'calculation'} data-checkpoint-id={pendingMultiplicationCheckpoint?.id} data-checkpoint-target={pendingMultiplicationCheckpoint?.target} data-event-ref={pendingMultiplicationCheckpoint?.eventRef} data-remaining-in-event={pendingMultiplicationCheckpoint ? currentMultiplicationCheckpoints.filter(candidate => !completedCheckpoints.has(candidate.id)).length : undefined}>
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-[#0F6E56] dark:text-teal-200" data-testid="unified-turn-label">{checkpointCanContinue ? <><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Bien joué</> : presentation.state === 'observe' ? <><Eye className="h-3.5 w-3.5" aria-hidden="true" />Regardons ensemble</> : <><Pencil className="h-3.5 w-3.5" aria-hidden="true" />{STUDENT_TURN_LABEL}</>}</p>
              {pendingMultiplicationCheckpoint && <p className="text-xs text-[#667085]" data-testid="multiplication-checkpoint-progress">Vérification {Math.min(completedInCurrentEvent + 1, currentMultiplicationCheckpoints.length)} / {currentMultiplicationCheckpoints.length}</p>}
            </div>
            <div className="mt-1 flex min-w-0 items-baseline gap-x-1.5">
              {/* Short phones hide the label row above: the turn stays stated next to the question. */}
              {!checkpointCanContinue && presentation.state !== 'observe' && <span className="unified-turn-inline shrink-0 text-[11px] font-extrabold uppercase tracking-wide text-[#0F6E56] dark:text-teal-200" data-testid="unified-turn-inline">{STUDENT_TURN_LABEL}</span>}
              <h3 className="min-w-0 flex-1 font-bold leading-5" data-testid="unified-checkpoint-question">{checkpointQuestion}</h3>
            </div>
            {checkpointExpression && <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900" data-testid="unified-checkpoint-expression">{checkpointExpression}</p>}
            <form id="unified-checkpoint-form" className="mt-2 flex min-w-0 flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); if (checkpointCanContinue) continueCorrectAnswer(); else submitAnswer(); }}>
              {pendingDecision?.decision && !checkpointCanContinue && !demonstrationRevealed && <div role="radiogroup" aria-label={checkpointQuestion} className="unified-decision-options grid w-full gap-1.5" data-testid="unified-decision-options">
                {pendingDecision.decision.options.map(option => {
                  const tried = triedOptions.includes(option.id);
                  const selected = answer === option.id;
                  return <label key={option.id} className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-[15px] font-medium leading-5 text-[#0F172A] transition-colors motion-reduce:transition-none focus-within:ring-2 focus-within:ring-[#12C6A0] focus-within:ring-offset-1 dark:text-slate-100',
                    selected ? 'border-[#12C6A0] bg-[#F2FBF8] dark:bg-teal-950/40' : 'border-[#EAECEF] bg-white dark:border-slate-700 dark:bg-slate-900',
                    tried && 'cursor-not-allowed border-dashed text-[#9CA3AF] line-through dark:text-slate-500',
                  )} data-testid="unified-decision-option" data-selected={selected ? 'true' : 'false'} data-tried={tried ? 'true' : 'false'}>
                    <input type="radio" name={pendingDecision.id} className="h-4 w-4 shrink-0 accent-[#12C6A0]" value={option.id} checked={selected} disabled={tried} onChange={() => setAnswer(option.id)} />
                    <span className="min-w-0">{option.label}{tried && <span className="sr-only"> (déjà essayé)</span>}</span>
                  </label>;
                })}
              </div>}
              {!pendingDecision && !checkpointCanContinue && <input ref={answerInputRef} aria-label="Ta réponse" inputMode={keypadOpen ? 'none' : (pendingMultiplicationCheckpoint?.target === 'place-value' ? 'text' : 'numeric')} value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-[#9FE1CB] bg-white px-3 text-slate-900" placeholder="Ta réponse" data-testid="unified-answer-input" autoComplete="off" />}
              {!pendingDecision && !checkpointCanContinue && <Button type="button" variant="outline" className="h-11 shrink-0" aria-pressed={keypadOpen} aria-label={keypadOpen ? 'Fermer le clavier numérique' : 'Ouvrir le clavier numérique'} data-testid="toggle-numeric-keypad" onClick={() => { const opening = !keypadOpen; setKeypadOpen(opening); if (!opening) requestAnimationFrame(() => answerInputRef.current?.focus()); }}>{keypadOpen ? <><span className="max-[400px]:hidden">Masquer les chiffres</span><span className="hidden max-[400px]:inline">Masquer</span></> : '123'}</Button>}
              {checkpointCanContinue
                ? <Button type="button" className="h-11 min-w-32" onClick={continueCorrectAnswer} data-testid="unified-primary-continue">Continuer <ChevronRight className="ml-1 h-4 w-4" /></Button>
                : !pendingDecision && <Button type="submit" className="h-11 min-w-28" disabled={!answer.trim()} data-testid="unified-primary-submit">Valider <ChevronRight className="ml-1 h-4 w-4" /></Button>}
            </form>
            {keypadOpen && !pendingDecision && !checkpointCanContinue && <div className="mt-2 max-w-xs" data-testid="checkpoint-keypad"><NumericKeypad onDigit={appendKeypadValue} onClear={() => setAnswer('')} onDelete={deleteKeypadValue} /></div>}
            <div className={cn('pt-1', !pendingDecision && 'min-h-6')} aria-live="polite">
              {feedback && <p role="status" className={cn('text-sm font-medium leading-5', checkpointCorrect ? 'text-emerald-700' : 'text-rose-700')} data-testid="unified-feedback">{feedback}</p>}
            </div>
            {hintLevel > 0 && <p className="pb-1 text-sm leading-5 text-[#374151] dark:text-slate-200 [@media(max-width:480px)_and_(max-height:680px)]:pb-0" data-testid="unified-hint">{hints[hintLevel - 1]}</p>}
            <div className="unified-checkpoint-actions flex flex-wrap items-center gap-1.5 pt-1 [@media(max-width:480px)_and_(max-height:680px)]:pt-0">
              <Button type="button" size="sm" variant="outline" className="min-h-10" data-testid="unified-hint-button" disabled={hintLevel >= hints.length} onClick={() => { const next = Math.min(hints.length, hintLevel + 1); setHintLevel(next); if (pendingMultiplicationCheckpoint) { emitLearningEvidence(nextEvidenceKey(pendingMultiplicationCheckpoint.id + ':hint'), 'hint_used', 'hint', pendingMultiplicationCheckpoint.id, { hintNumber: next, hintsUsed: next }); if (next >= 2) { setIncreaseSupportAfterCheckpoint(true); if (pendingMultiplicationCheckpoint.kind === 'decision') noteDecisionDifficulty(pendingMultiplicationCheckpoint.target); } } }}><Lightbulb className="mr-1 h-4 w-4" />Indice{hintLevel > 0 ? ' (' + hintLevel + '/' + hints.length + ')' : ''}</Button>
              {pendingMultiplicationCheckpoint?.digitStep && multiplicationStep && !demonstrationRevealed && !showMultiplicationAssistance && (pendingDecision ? pendingDecision.target === 'decision-write-result' : pendingMultiplicationCheckpoint.target !== 'carry-sum') && <Button type="button" size="sm" variant="outline" className="min-h-10" data-testid="request-multiplication-visual-help" onClick={() => { if (pendingDecision) setGuided(true); setShowMultiplicationAssistance(true); setSuggestedMultiplicationAssistance(lastIncorrectResponse?.checkpointId === pendingMultiplicationCheckpoint.id ? suggestMultiplicationRemediation(pendingMultiplicationCheckpoint, lastIncorrectResponse.answer, useMultiplicationTables) : undefined); setAutoPlaying(false); setPaused(true); }}>Aide visuelle</Button>}
              {guided && pendingMultiplicationCheckpoint && !demonstrationRevealed && <Button ref={guidedDemonstrationRef} type="button" size="sm" variant="outline" className="min-h-10" data-testid="show-guided-demonstration" onClick={revealGuidedDemonstration}>Démonstration</Button>}
              {!assistanceReady && <span role="status" className="text-xs text-muted-foreground">Ajustement de l’aide…</span>}
              {/* A decision keeps its primary action beside the help buttons, so the choices and the board stay visible together. */}
              {pendingDecision && !checkpointCanContinue && !demonstrationRevealed && <Button type="submit" form="unified-checkpoint-form" className="ml-auto h-11 min-w-28 flex-1" disabled={!answer.trim()} data-testid="unified-primary-submit">Valider <ChevronRight className="ml-1 h-4 w-4" /></Button>}
            </div>
            {demonstrationRevealed && pendingMultiplicationCheckpoint && <div className="mt-2 rounded-lg bg-[#F2FBF8] p-2 text-sm leading-5 text-slate-700 dark:bg-slate-800 dark:text-slate-200" data-testid="guided-demonstration">
              <p>{pendingMultiplicationCheckpoint.dialogue?.demonstration ?? (authoredCalculationApplies ? authoredEvent?.remediation?.afterRepeatedErrors : undefined) ?? (dialogueExpression ? 'Regardons ensemble : ' + dialogueExpression + ' = ' + expected + '.' : 'Démonstration guidée : ' + checkpointQuestion + ' ' + expected + '.')}</p>
              <Button type="button" size="sm" className="mt-2 min-h-10" onClick={continueAfterDemonstration}>J’ai compris, continuer</Button>
            </div>}
            {showMultiplicationAssistance && visualAssistanceTarget && pendingMultiplicationCheckpoint?.digitStep && multiplicationStep && createPortal(<MultiplicationVisualAssistance
              key={pendingMultiplicationCheckpoint.id + ':' + (suggestedMultiplicationAssistance ?? 'choose')}
              step={multiplicationStep}
              checkpoint={pendingMultiplicationCheckpoint}
              suggestedKind={suggestedMultiplicationAssistance}
              useTables={useMultiplicationTables}
              onClose={() => { setShowMultiplicationAssistance(false); setSuggestedMultiplicationAssistance(undefined); }}
              onInteraction={kind => {
                setGuided(true);
                // A decision stays the learner's: visual help supports it without resolving it.
                if (!pendingDecision) setDemonstrationRevealed(true);
                setAutoPlaying(false);
                setPaused(true);
                emitLearningEvidence(nextEvidenceKey(pendingMultiplicationCheckpoint.id + ':visual-help'), 'demonstration_viewed', 'demonstration', pendingMultiplicationCheckpoint.id, { assistance: kind, attempts, hintsUsed: hintLevel });
              }}
              onResolved={({ target, completesPrimary }) => {
                if (['place-value', 'incoming-carry', 'written-digit', 'outgoing-carry', 'intermediate'].includes(target)) setGuided(true);
                if (pendingDecision) {
                  setGuided(true);
                  setFeedback('Aide terminée. Regarde les choix et décide à nouveau.');
                } else if (completesPrimary) {
                  setCheckpointAwaitingContinue(pendingMultiplicationCheckpoint);
                  setCompletedCheckpoints(current => new Set(current).add(pendingMultiplicationCheckpoint.id));
                  lockEventAssistance();
                  emitLearningEvidence(nextEvidenceKey(pendingMultiplicationCheckpoint.id + ':success'), 'assisted_success', 'assisted', pendingMultiplicationCheckpoint.id, { attempts, hintsUsed: hintLevel });
                  setFeedback('Réussi avec l’aide visuelle. Tu peux continuer.');
                  setSuccessfulCheckpointStreak(0);
                } else {
                  setGuided(true);
                  setFeedback('Aide terminée. Reprends le calcul de cette colonne.');
                }
                setShowMultiplicationAssistance(false);
                setSuggestedMultiplicationAssistance(undefined);
                setPaused(false);
              }}
            />, visualAssistanceTarget)}
            {divisionStep && engine.operation === 'division' && (checkpointRevealed
              ? <Button className="mt-2 min-h-10" type="button" size="sm" variant="outline" onClick={() => { moveTo(eventIndex + 1); setIndependent(true); }}>Poursuivre en autonomie</Button>
              : <DivisionCheckpointHelp key={eventIndex} divisor={engine.right} step={divisionStep} showMethod={methodHelp} onShowMethod={() => setMethodHelp(true)} canDemonstrate={attempts >= 2} onDemonstrate={() => setGuided(true)} />)}
          </div>}

          {/* A step the learner only watches still needs a way forward when the explanation is not playing by itself. */}
          {selfPacedIntro && <Button type="button" className="col-start-1 row-start-3 h-11 w-full lg:row-auto" onClick={() => moveTo(eventIndex + 1)} disabled={!assistanceReady} data-testid="unified-intro-continue">Continuons ensemble <ChevronRight className="ml-1 h-4 w-4" /></Button>}
          {!checkpoint && event.kind !== 'complete' && event.kind !== 'intro' && !autoPlaying && studentContext && <Button type="button" className="h-11 w-full" onClick={() => moveTo(eventIndex + 1)} data-testid="unified-observe-continue">Continuer <ChevronRight className="ml-1 h-4 w-4" /></Button>}

          {multiplicationEngine && !pendingMultiplicationCheckpoint && isCorrectFeedback(feedback) && <p role="status" className="min-h-6 text-sm font-medium text-emerald-700" data-testid="unified-feedback">{feedback}</p>}

          {event.kind === 'complete' && <div className="unified-completion rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/30" data-testid="unified-complete">
            <div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" /><div><h3 className="font-bold">Méthode terminée</h3><p className="mt-1 text-sm leading-5">Tu peux essayer seul un calcul différent ou retourner à ton exercice.</p></div></div>
            {multiplicationEngine && !transferStarted && transferTask && <div className="mt-2" data-testid="transfer-offer">
              <p className="text-sm font-semibold">Exercice de transfert · même objectif et difficulté</p>
            </div>}
            {transferStarted && transferTask && <div className="mt-2" data-testid="transfer-checkpoint">
              <h4 className="font-semibold">Calcule {transferTask.expression} = ?</h4>
              {!transferSucceeded && <form className="mt-2 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); submitTransfer(); }}>
                <input aria-label="Résultat du nouvel exercice" inputMode={keypadOpen ? 'none' : 'numeric'} value={transferAnswer} onChange={event => setTransferAnswer(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-emerald-300 bg-white px-3 text-slate-900" />
                <Button type="submit" className="min-h-11" disabled={!transferAnswer.trim()}>Vérifier</Button>
                <Button type="button" variant="outline" className="min-h-11" aria-pressed={keypadOpen} onClick={() => setKeypadOpen(value => !value)}>123</Button>
              </form>}
              {keypadOpen && transferStarted && !transferSucceeded && <div className="mt-2 max-w-xs"><NumericKeypad onDigit={digit => setTransferAnswer(value => value + digit)} onClear={() => setTransferAnswer('')} onDelete={() => setTransferAnswer(value => value.slice(0, -1))} /></div>}
              {transferFeedback && <p role="status" className="mt-1 min-h-6 text-sm" data-testid="transfer-feedback">{transferFeedback}</p>}
              {!transferSucceeded && <div className="mt-1 flex flex-wrap gap-1.5">
                <Button type="button" size="sm" variant="outline" className="min-h-10" disabled={transferHints >= 3} onClick={() => { const next = Math.min(3, transferHints + 1); setTransferHints(next); setTransferHelpShown(true); emitLearningEvidence(nextEvidenceKey('transfer:' + transferTask.expression + ':hint'), 'hint_used', 'hint', 'transfer:' + transferTask.expression, { hintNumber: next, hintsUsed: next }); }}>Indice {transferHints ? '(' + transferHints + '/3)' : ''}</Button>
                {transferAttempts >= 2 && <p className="w-full rounded bg-emerald-50 p-2 text-sm" data-testid="transfer-remediation">Décompose le nombre en dizaines et unités. Calcule chaque produit, puis aligne et additionne les valeurs de position.</p>}
                {transferHints > 0 && <p className="w-full text-sm" data-testid="transfer-hint">{transferHints === 1 ? 'Commence par séparer ' + transferTask.left + ' en dizaines et unités.' : transferHints === 2 ? 'Calcule chaque partie avec le multiplicateur, puis conserve les rangs.' : 'Additionne les produits partiels en alignant unités, dizaines et centaines.'}</p>}
                {transferAttempts >= 2 && chooseMultiplicationTransfer(multiplicationEngine!, originalHomeworkText, [...excludedTransferExpressions, transferTask.expression]) && <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={startAnotherTransfer}>Essayer un autre exemple</Button>}
              </div>}
            </div>}
            {!transferStarted && !transferTask && <p className="mt-2 text-sm">Aucun nouvel exemple sûr et de difficulté comparable n’est disponible. Tu peux reprendre ton exercice original.</p>}
            <div className="unified-completion-actions mt-2 flex gap-2">
              {onRetryOriginal && <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={onRetryOriginal} data-testid="retry-original-homework">Retourner à mon exercice</Button>}
              {multiplicationEngine && transferTask && !transferStarted && <Button type="button" className="min-h-11 flex-1" onClick={() => { setTransferStarted(true); setTransferSucceeded(false); setTransferAnswer(''); setTransferFeedback(null); emitLearningEvidence('transfer:' + transferTask.expression + ':exposure', 'concept_exposure', 'exposure', 'transfer:' + transferTask.expression, { total: 1 }); }}>Essayer seul</Button>}
            </div>
          </div>}
        </div>

        <div className="unified-math-column min-w-0">
          {showMultiplicationAssistance
            ? <div ref={setVisualAssistanceTarget} className="unified-visual-assistance-canvas min-h-0 overflow-y-auto rounded-xl border border-sky-200 bg-sky-50 p-2" data-testid="unified-visual-assistance-canvas" aria-label="Aide visuelle interactive" />
            : <div className="unified-board-slot min-w-0" data-testid="unified-board-slot">
              {transferStarted && transferTask
                ? <UnifiedMultiplicationMathBoard engine={transferTask.engine} event={{ kind: 'calculation', stepIndex: 0, revealCheckpointAnswer: false }} expression={transferTask.expression} />
                : <UnifiedMathBoard engine={engine} event={event} expression={selectedExpression} revealCheckpoint={multiplicationEngine ? multiplicationBoardRevealed : checkpointRevealed} checkpointTarget={pendingMultiplicationCheckpoint?.target} decisionState={boardDecisionState} columnChoice={boardColumnChoice} multiplicationMethod={multiplicationMethod} />}
            </div>}
          {multiplicationEngine && <div className={cn('unified-playback-controls', studentContext && 'hidden')} aria-label="Contrôles de l’explication">
            <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={replaySession}><RotateCcw className="mr-1 h-4 w-4" />Rejouer</Button>
            <Button type="button" variant="outline" size="sm" className="min-h-10" disabled={eventIndex === 0} onClick={() => moveTo(eventIndex - 1)}><ChevronLeft className="mr-1 h-4 w-4" />Précédent</Button>
            {autoPlaying && !checkpoint && <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={() => { setAutoPlaying(false); setPaused(true); }}><Pause className="mr-1 h-4 w-4" />Pause</Button>}
          </div>}
          {autoPlaying && !checkpoint && !selfPacedIntro && <p className="mt-1 text-center text-xs text-slate-500" aria-live="polite">La démonstration avance automatiquement.</p>}
        </div>
      </div>

    </section>
  </main>;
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
  const [resolution, setResolution] = useState<{ key: string; expression: string; artifact: UnifiedTeachingArtifact | null; metadata: UnifiedArtifactLibraryMetadata | null; lookupStatus: 'not-eligible' | 'hit' | 'miss' | 'unavailable' } | null>(null);
  const key = `${learnerId ?? 'demo'}:${originalExpression ?? initialExpression}:${topicId ?? ''}:${objectiveId ?? ''}:${language}`;
  useEffect(() => {
    let active = true;
    if (!hasStudentContext || !originalExpression || !learnerId || !topicId || !objectiveId) {
      setResolution({ key, expression: initialExpression, artifact: null, metadata: null, lookupStatus: 'not-eligible' });
      return () => { active = false; };
    }
    setResolution(null);
    void retrieveApprovedUnifiedTeachingArtifact({ learnerId, originalExpression, language, topicId, objectiveId })
      .then((hit) => { if (active) setResolution({ key, expression: resolveLibraryFirstExample(hit, initialExpression), artifact: hit?.artifact ?? null, metadata: hit?.metadata ?? null, lookupStatus: hit ? 'hit' : 'miss' }); })
      .catch(() => { if (active) setResolution({ key, expression: initialExpression, artifact: null, metadata: null, lookupStatus: 'unavailable' }); });
    return () => { active = false; };
  }, [key, hasStudentContext, learnerId, language, topicId, objectiveId, originalExpression, initialExpression]);
  if (!resolution || resolution.key !== key) return <div className="p-4 text-sm" role="status" data-testid="unified-artifact-retrieval" data-status="pending">{studentContext?.language === 'fr' ? 'Recherche d’un exemple pédagogique…' : 'Looking for a teaching example…'}</div>;
  return <div data-testid="unified-artifact-retrieval" data-status={resolution.lookupStatus} data-content-source={resolution.artifact ? 'approved-artifact' : 'deterministic'}><UnifiedExplainSessionCore {...props} initialExpression={resolution.expression} preloadedArtifact={resolution.artifact} resolvedArtifactMetadata={resolution.metadata} /></div>;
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
  const [demonstrationRevealed, setDemonstrationRevealed] = useState(false);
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
      {canDemonstrate && !demonstrationRevealed && <Button type="button" size="sm" variant="outline" onClick={() => { setDemonstrationRevealed(true); onDemonstrate(); }}>Voir une démonstration guidée</Button>}
      {demonstrationRevealed && <p className="rounded-md bg-amber-50 p-3 text-sm leading-6" data-testid="guided-demonstration">
        {step.quotientDigit} jetons ont été distribués dans chacune des {divisor} parts : {step.quotientDigit} × {divisor} = {step.product}. Il reste {step.remainder} jeton{step.remainder === 1 ? '' : 's'} à répartir.
      </p>}
    </div>
  );
}

export default function UnifiedExplainPrototypePage() {
  const [example, setExample] = useState('33 × 4');
  const reviewArtifactsById = useMemo(() => new Map(cm1MultiplicationReviewArtifacts.map(artifact => [artifact.artifactId, artifact])), []);
  const searchParams = new URLSearchParams(window.location.search);
  const requestedReviewId = searchParams.get('review') ?? '';
  const hasReviewQuery = searchParams.has('review');
  const [reviewArtifactId, setReviewArtifactId] = useState(() => reviewArtifactsById.has(requestedReviewId) ? requestedReviewId : '');
  const requestedMode = new URLSearchParams(window.location.search).get('mode');
  const [reviewAssistance, setReviewAssistance] = useState<MultiplicationAssistanceMode>(requestedMode === 'independent' || requestedMode === 'intensive' ? requestedMode : 'guided');
  const [returnedToSimulatedHomework, setReturnedToSimulatedHomework] = useState(false);
  const examples = ['33 × 4', '84 ÷ 7', '347 ÷ 6', '1256 ÷ 12', '3/4 + 1/2', '3/4 − 1/4', '3/4 ? 2/3', '2/3 × 3/4', '3/4 ÷ 1/2', '6/8 en fraction simplifiée', '3/4 = ?/8', '7/4 en nombre mixte', '1 3/4 en fraction impropre', 'Placer 3/4 sur la droite', '12,35 + 2', '25 % de 80', '20 sur 80 en pourcentage', '80 après augmentation de 10 %', '80 après réduction de 10 %', '3 → 12 ; 5 → ?', '12 ÷ 3 pour une unité', 'Placer 1,25 sur la droite', 'Décomposer 12,35', '2,05 ? 2,5', '3/4 en écriture décimale', ...advancedActivityExamples, ...Object.keys(geometryTeachingFixtures)];
  const reviewArtifact = reviewArtifactId ? reviewArtifactsById.get(reviewArtifactId) ?? null : null;
  useEffect(() => {
    if (!reviewArtifactId && !hasReviewQuery) return;
    const url = new URL(window.location.href);
    if (reviewArtifactId) url.searchParams.set('review', reviewArtifactId);
    else url.searchParams.delete('review');
    url.searchParams.set('mode', reviewAssistance);
    window.history.replaceState({}, '', url);
  }, [reviewArtifactId, reviewAssistance, hasReviewQuery]);
  return <div>
    {reviewArtifact ? <section className="mx-auto max-w-5xl px-4 pt-5" aria-label="Relecture pédagogique des artefacts CM1" data-testid="cm1-artifact-review">
      <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <strong>Relecture simulée — contenu technique, non approuvé.</strong> Profil pédagogique simulé : France · CM1. Le texte vient de la copie locale, inchangée, du batch ChatGPT; ce n’est pas une lecture authentifiée de la bibliothèque hébergée. Le composant partagé fonctionne sans élève connecté et n’enregistre aucune progression, preuve d’apprentissage ou maîtrise.
      </div>
      <dl className="mb-4 grid gap-2 rounded-xl border bg-white p-4 text-sm sm:grid-cols-2" data-testid="review-artifact-metadata">
        <div><dt className="font-semibold">Identifiant</dt><dd className="break-all font-mono text-xs">{reviewArtifact.artifactId}</dd></div>
        <div><dt className="font-semibold">Curriculum</dt><dd>{reviewArtifact.metadata.countryCode.toUpperCase()} · {reviewArtifact.metadata.curriculum} · {reviewArtifact.metadata.curriculumVersion} · {reviewArtifact.metadata.schoolLevel}</dd></div>
        <div><dt className="font-semibold">Objectif</dt><dd>{reviewArtifact.metadata.learningObjective}</dd></div>
        <div><dt className="font-semibold">Difficulté · méthode</dt><dd>{reviewArtifact.metadata.difficultyBand} · {reviewArtifact.metadata.teachingMethod}</dd></div>
      </dl>
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
        <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">Artefact importé
          <select className="block h-11 w-full min-w-0 max-w-full truncate rounded-md border bg-background px-3" value={reviewArtifactId} onChange={event => setReviewArtifactId(event.target.value)}>
            {cm1MultiplicationReviewArtifacts.map(artifact => <option key={artifact.artifactId} value={artifact.artifactId}>{artifact.canonicalExample.expression} · {artifact.artifactId}</option>)}
          </select>
        </label>
        <label className="grid min-w-48 gap-1 text-sm font-semibold">Aide simulée
          <select className="h-11 rounded-md border bg-background px-3" value={reviewAssistance} onChange={event => setReviewAssistance(event.target.value as MultiplicationAssistanceMode)}>
            <option value="independent">Autonome</option><option value="guided">Guidée</option><option value="intensive">Pas à pas</option>
          </select>
        </label>
      </div>
      {returnedToSimulatedHomework ? <section className="mx-auto max-w-5xl rounded-2xl border border-emerald-200 bg-white p-6" data-testid="simulated-original-homework">
        <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Exercice original simulé · France · CM1</p>
        <h2 className="mt-2 text-2xl font-extrabold">44 × 9</h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">L’explication sur un exemple différent est terminée. L’élève revient à son exercice et peut retenter le calcul seul. Le résultat n’est pas affiché et aucune réponse ni progression n’est enregistrée.</p>
        <Button type="button" className="mt-4" onClick={() => setReturnedToSimulatedHomework(false)}>Revoir l’exemple guidé</Button>
      </section> : <UnifiedExplainSessionCore key={`${reviewArtifact.artifactId}:${reviewAssistance}`} initialExpression={reviewArtifact.canonicalExample.expression} originalHomeworkText="44 × 9" onRetryOriginal={() => setReturnedToSimulatedHomework(true)} preloadedArtifact={reviewArtifact} evidenceMode="synthetic" initialAssistanceMode={reviewAssistance} reviewMode />}
    </section> : <>
      <nav className="mx-auto flex max-w-5xl flex-wrap gap-2 px-4 pt-12 sm:pt-4" aria-label="Sélection du prototype pédagogique">
        {examples.map(item=><Button key={item} type="button" size="sm" variant={example===item?'default':'outline'} className="h-auto min-h-9 max-w-full whitespace-normal text-left" onClick={()=>setExample(item)}>{prototypeCategory(item)} · {item}</Button>)}
      </nav>
      <UnifiedExplainSession key={example} initialExpression={example} />
    </>}
  </div>;
}
