Warning: truncated output (original token count: 27262)
Total output lines: 1201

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
import { multiplicationConceptIntro, multiplicationRemediation, suggestMultiplicationRemediation, originalMultiplicationFeedback } from '@/features/explanations/multiplicationPedagogy';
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

function UnifiedMathBoard({ engine, event, expression, revealCheckpoint, checkpointTarget, decisionState, columnChoice }: { engine: PrototypeEngine; event: PrototypeEvent; expression: string; revealCheckpoint: boolean; checkpointTarget?: MultiplicationCheckpoint['target']; decisionState?: MultiplicationBoardDecisionState; columnChoice?: BoardColumnChoice }) {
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
    return <UnifiedMultiplicationMathBoard engine={engine.multiplication} event={boardEvent} expression={expression} columnChoice={columnChoice} />;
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
  const [transferHints…17262 tokens truncated…tempts >= 2 && <p className="w-full rounded bg-emerald-50 p-2 text-sm" data-testid="transfer-remediation">Décompose le nombre en dizaines et unités. Calcule chaque produit, puis aligne et additionne les valeurs de position.</p>}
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
                : <UnifiedMathBoard engine={engine} event={event} expression={selectedExpression} revealCheckpoint={multiplicationEngine ? multiplicationBoardRevealed : checkpointRevealed} checkpointTarget={pendingMultiplicationCheckpoint?.target} decisionState={boardDecisionState} columnChoice={boardColumnChoice} />}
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
