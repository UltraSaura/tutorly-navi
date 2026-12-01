import { useMemo, useState, type ReactNode } from 'react';
import { PageMeta } from '@/components/seo/PageMeta';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Pause, Play, RotateCcw } from 'lucide-react';
import { buildMultiplicationEngine, type MultiplicationDigitStep, type MultiplicationEngineResult } from '@/utils/unifiedMultiplicationEngine';

type ExplainEvent =
  | { kind: 'intro' }
  | { kind: 'digit'; stepIndex: number }
  | { kind: 'addition'; stepIndex: number }
  | { kind: 'complete' };

const similarExample = { grade: 'CM1', language: 'fr', country: 'FR', curriculum: 'cycle-3', teachingMethod: 'place-value-column' } as const;

function parseExample(expression: string): [number, number] {
  const match = expression.match(/^(\d+)\s*[×*]\s*(\d+)$/);
  if (!match) throw new Error(`Unsupported prototype expression: ${expression}`);
  return [Number(match[1]), Number(match[2])];
}

function buildExplainEvents(engine: MultiplicationEngineResult): ExplainEvent[] {
  return [
    { kind: 'intro' },
    ...engine.digitSteps.map((_, stepIndex) => ({ kind: 'digit' as const, stepIndex })),
    ...(engine.multiplierDigits.length > 1 ? engine.additionSteps.map((_, stepIndex) => ({ kind: 'addition' as const, stepIndex })) : []),
    { kind: 'complete' },
  ];
}

function eventIsCheckpoint(event: ExplainEvent, engine: MultiplicationEngineResult) {
  return event.kind === 'digit' && engine.digitSteps[event.stepIndex].multiplicandColumn === 0;
}

function UnifiedMathBoard({ engine, event, expression }: { engine: MultiplicationEngineResult; event: ExplainEvent; expression: string }) {
  const visibleDigitSteps = event.kind === 'digit' ? engine.digitSteps.slice(0, event.stepIndex + 1) : event.kind === 'intro' ? [] : engine.digitSteps;
  const visibleAdditionSteps = event.kind === 'addition' ? engine.additionSteps.slice(0, event.stepIndex + 1) : event.kind === 'complete' ? engine.additionSteps : [];
  const activeDigit = event.kind === 'digit' ? engine.digitSteps[event.stepIndex] : null;
  const activeRow = activeDigit?.row ?? engine.multiplierDigits.length - 1;
  const columns = Math.max(engine.multiplicandDigits.length, Object.keys(engine.resultDigitsByPosition).length, engine.partialProducts.reduce((max, row) => Math.max(max, ...Object.keys(row.digitsByResultPosition).map(Number)), 0) + 1, 3);
  const gridStyle = { gridTemplateColumns: `2.25rem repeat(${columns}, minmax(2.5rem, 3.5rem))` };
  const activeColumn = activeDigit?.multiplicandColumn ?? -1;
  const cellForPosition = (position: number, content: ReactNode, className = '') => <span key={position} className={cn('flex min-h-10 items-center justify-center rounded-lg', className)}>{content}</span>;
  const activeRowSteps = visibleDigitSteps.filter(step => step.row === activeRow);
  const carrySteps = new Map<number, MultiplicationDigitStep>();
  activeRowSteps.forEach(step => { if (step.outgoingCarry > 0 && step.carryPosition < engine.multiplicandDigits.length) carrySteps.set(step.carryPosition, step); });
  const partialRows = engine.partialProducts.flatMap(partial => {
    const rowSteps = visibleDigitSteps.filter(step => step.row === partial.row);
    if (rowSteps.length === 0) return [];
    const digitsByResultPosition: Record<number, number> = {};
    rowSteps.forEach(step => { digitsByResultPosition[step.resultPosition] = step.writtenDigit; });
    if (rowSteps.length === engine.multiplicandDigits.length) {
      const finalCarry = rowSteps.at(-1)?.outgoingCarry || 0;
      if (finalCarry > 0) digitsByResultPosition[engine.multiplicandDigits.length + partial.row] = finalCarry;
    }
    return [{ ...partial, digitsByResultPosition }];
  });
  const finalDigits: Record<number, number> = {};
  visibleAdditionSteps.forEach(step => { finalDigits[step.column] = step.writtenDigit; });

  return <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner dark:border-sky-900 dark:bg-sky-950/30" data-testid="unified-math-board">
    <div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200"><span>{activeDigit ? `Calcul de la colonne ${activeDigit.multiplicandColumn === 0 ? 'des unités' : 'suivante'}` : event.kind === 'addition' ? 'Addition des produits' : event.kind === 'complete' ? 'Calcul terminé' : 'Préparation'}</span><span aria-label="Exemple similaire">{expression}</span></div>
    <div className="mx-auto max-w-sm overflow-hidden rounded-xl bg-white px-3 py-5 shadow-sm dark:bg-slate-950 sm:px-5">
      <div className="grid gap-1 text-center font-mono text-sm font-bold text-slate-600 dark:text-slate-300" style={gridStyle} aria-label="Retenues de multiplication" data-testid="carry-row"><span />{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const carry = carrySteps.get(position); const consumed = carry ? activeRowSteps.some(step => step.multiplicandColumn > carry.multiplicandColumn) : false; return cellForPosition(position, carry ? <span className={cn(consumed && 'line-through opacity-50')} data-testid={`carry-${activeRow}-${position}`}>{carry.outgoingCarry}</span> : ''); })}</div>
      <div className="grid gap-1 text-center font-mono text-2xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} data-testid="multiplicand-row"><span />{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const digitIndex = engine.multiplicandDigits.length - 1 - position; const digit = digitIndex >= 0 ? engine.multiplicandDigits[digitIndex] : ''; return cellForPosition(position, digit, activeColumn === position ? 'bg-amber-100 text-amber-950' : ''); })}</div>
      <div className="grid gap-1 text-center font-mono text-2xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} data-testid="multiplier-row"><span className="text-xl font-sans font-normal text-slate-500">×</span>{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const digitIndex = engine.multiplierDigits.length - 1 - position; const digit = digitIndex >= 0 ? engine.multiplierDigits[digitIndex] : ''; return cellForPosition(position, digit, activeDigit?.row === 0 && activeColumn === 0 && position === 0 ? 'bg-amber-100 text-amber-950' : ''); })}</div>
      <div className="my-2 border-t-2 border-slate-400 dark:border-slate-600" />
      <div className="space-y-1" data-testid="partial-products">{partialRows.map(partial => <div className="grid gap-1 text-center font-mono text-xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} key={partial.row} data-testid={`partial-product-${partial.row}`}><span className="text-xs font-sans text-slate-400">{partial.row > 0 ? '+' : ''}</span>{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; const isCurrent = activeDigit?.row === partial.row && activeDigit.resultPosition === position; return cellForPosition(position, partial.digitsByResultPosition[position] ?? '', isCurrent ? 'bg-emerald-100 text-emerald-900' : ''); })}</div>)}</div>
      {engine.partialProducts.length > 1 && visibleAdditionSteps.length > 0 && <><div className="my-2 border-t-2 border-slate-400 dark:border-slate-600" data-testid="final-addition-separator" /><div className="grid gap-1 text-center font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300" style={gridStyle} data-testid="final-total"><span />{Array.from({ length: columns }, (_, index) => { const position = columns - index - 1; return cellForPosition(position, finalDigits[position] ?? ''); })}</div></>}
      {event.kind === 'complete' && <p className="mt-3 text-center text-sm font-medium text-emerald-800 dark:text-emerald-200">{expression} = {engine.product}</p>}
    </div>
  </div>;
}

export default function UnifiedExplainPrototypePage() {
  const [selectedExpression, setSelectedExpression] = useState('33 × 4');
  const [eventIndex, setEventIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [guided, setGuided] = useState(false);
  const [multiplicand, multiplier] = parseExample(selectedExpression);
  const engine = useMemo(() => buildMultiplicationEngine(multiplicand, multiplier), [multiplicand, multiplier]);
  const events = useMemo(() => buildExplainEvents(engine), [engine]);
  const event = events[Math.min(eventIndex, events.length - 1)];
  const currentDigit = event.kind === 'digit' ? engine.digitSteps[event.stepIndex] : null;
  const checkpoint = eventIsCheckpoint(event, engine);
  const expected = currentDigit?.intermediate ?? 0;
  const availableHints = currentDigit ? [`Observe la colonne active de ${selectedExpression}.`, `${currentDigit.multiplicandDigit} × ${currentDigit.multiplierDigit}${currentDigit.incomingCarry ? ` + ${currentDigit.incomingCarry}` : ''} = ${currentDigit.intermediate}.`] : [];
  const canAdvance = !paused && (!checkpoint || feedback?.startsWith('Correct') === true);
  const title = event.kind === 'intro' ? 'Regardons un exemple différent' : event.kind === 'digit' ? `Calculons ${currentDigit?.multiplicandDigit} × ${currentDigit?.multiplierDigit}` : event.kind === 'addition' ? 'Additionnons les produits partiels' : 'Méthode terminée';
  const teacherExplanation = event.kind === 'intro'
    ? `Nous allons apprendre la méthode avec ${selectedExpression}, puis tu retourneras à ton exercice original.`
    : event.kind === 'digit'
      ? `${currentDigit?.multiplicandDigit} × ${currentDigit?.multiplierDigit}${currentDigit?.incomingCarry ? ` + ${currentDigit.incomingCarry}` : ''} = ${currentDigit?.intermediate}. J’écris ${currentDigit?.writtenDigit} dans la colonne du résultat${currentDigit?.outgoingCarry ? ` et je place ${currentDigit.outgoingCarry} en retenue pour la colonne suivante.` : '.'}`
      : event.kind === 'addition'
        ? `Dans la colonne ${event.stepIndex + 1}, j’additionne les chiffres des produits partiels et la retenue de cette addition.`
        : `Tu as suivi chaque colonne et chaque retenue. Tu peux maintenant retourner à ton exercice original.`;
  const moveTo = (nextIndex: number) => { setEventIndex(Math.max(0, Math.min(events.length - 1, nextIndex))); setAnswer(''); setFeedback(null); setHintLevel(0); setAttempts(0); setGuided(false); setPaused(false); };
  const submitAnswer = () => { const normalized = answer.trim().replace(/\s/g, ''); if (normalized === String(expected)) { setFeedback(`Correct : ${expected}. On peut continuer.`); setPaused(false); return; } const nextAttempts = attempts + 1; setAttempts(nextAttempts); setFeedback('Pas encore. Reprends le calcul de cette colonne.'); if (nextAttempts >= 2) setGuided(true); };
  const selectExpression = (expression: string) => { setSelectedExpression(expression); setEventIndex(0); setPaused(false); setAnswer(''); setFeedback(null); setHintLevel(0); setAttempts(0); setGuided(false); };

  return <main className="min-h-screen bg-[#F7F8FC] px-4 pb-24 pt-6 text-[#17213C] dark:bg-slate-950 dark:text-slate-100">
    <PageMeta title="Stuwy Explain · Prototype unifié" description="Prototype Stuwy Explain avec explication et animation synchronisées." />
    <div className="mx-auto max-w-5xl"><header className="mb-5"><p className="text-sm font-bold text-[#087F68]">Prototype phase 1 · Stuwy Explain</p><h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Une seule explication, du calcul à l’essai</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#667085] dark:text-slate-300">Nous travaillons avec un exemple différent : <strong>{selectedExpression}</strong>. Le tableau, l’explication et tes questions avancent ensemble. Ton exercice original reste confidentiel.</p></header>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6" data-testid="unified-explain-prototype"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Exemple similaire · {similarExample.grade} · {similarExample.language.toUpperCase()}</p><h2 className="mt-1 text-xl font-bold">{title}</h2></div><span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">Étape {eventIndex} / {events.length - 1}</span></div>
        <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Choisir un exemple de multiplication"><span className="text-sm font-semibold text-slate-600 dark:text-slate-300">Exemple :</span>{(['33 × 4', '242 × 46'] as const).map(expression => <Button key={expression} type="button" size="sm" variant={selectedExpression === expression ? 'default' : 'outline'} onClick={() => selectExpression(expression)}>{expression}</Button>)}</div>
        <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-label="Progression de l’explication" role="progressbar" aria-valuemin={0} aria-valuemax={events.length - 1} aria-valuenow={eventIndex}><div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${(eventIndex / (events.length - 1)) * 100}%` }} /></div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start"><div className="order-2 space-y-4 lg:order-1"><div className="rounded-xl border border-teal-100 bg-teal-50 p-4 dark:border-teal-900 dark:bg-teal-950/30"><p className="text-xs font-bold uppercase tracking-wide text-teal-800 dark:text-teal-200">Explication du professeur</p><p className="mt-2 text-base leading-7 text-slate-800 dark:text-slate-100" data-testid="unified-teacher-text">{teacherExplanation}</p></div>
          {checkpoint && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30" data-testid="unified-checkpoint"><p className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">À toi</p><h3 className="mt-2 font-bold">Combien font {currentDigit?.multiplicandDigit} × {currentDigit?.multiplierDigit}{currentDigit?.incomingCarry ? ` + ${currentDigit.incomingCarry}` : ''} ?</h3><form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); submitAnswer(); }}><input aria-label="Ta réponse" inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-amber-300 bg-white px-3 text-slate-900" placeholder="Ta réponse" /><Button type="submit" disabled={!answer.trim()}>Valider</Button></form>{feedback && <p role="status" className={cn('mt-3 text-sm font-medium', feedback.startsWith('Correct') ? 'text-emerald-700' : 'text-rose-700')} data-testid="unified-feedback">{feedback}</p>}<div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setHintLevel(level => Math.min(2, level + 1))}><Lightbulb className="mr-1 h-4 w-4" />Indice {hintLevel > 0 ? `(${hintLevel}/2)` : ''}</Button>{guided && <span className="rounded-md bg-white px-3 py-2 text-sm text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200" data-testid="guided-demonstration">Démonstration guidée : {currentDigit?.multiplicandDigit} × {currentDigit?.multiplierDigit}{currentDigit?.incomingCarry ? ` + ${currentDigit.incomingCarry}` : ''} = {expected}.</span>}</div>{hintLevel > 0 && <p className="mt-2 text-sm text-amber-900 dark:text-amber-100" data-testid="unified-hint">{availableHints[hintLevel - 1]}</p>}</div>}
          {event.kind === 'complete' && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30" data-testid="unified-complete"><div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-700" /><div><h3 className="font-bold">Méthode terminée</h3><p className="mt-1 text-sm leading-6">Tu peux maintenant retourner à ton exercice original et essayer seul.</p></div></div><Button type="button" className="mt-4 w-full" onClick={() => window.history.back()}>Retourner à mon exercice original</Button></div>}</div>
          <div className="order-1 lg:order-2"><UnifiedMathBoard engine={engine} event={event} expression={selectedExpression} /><div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Contrôles de l’explication"><Button type="button" variant="outline" size="sm" onClick={() => moveTo(0)}><RotateCcw className="mr-1 h-4 w-4" />Rejouer</Button><Button type="button" variant="outline" size="sm" disabled={eventIndex === 0} onClick={() => moveTo(eventIndex - 1)}><ChevronLeft className="mr-1 h-4 w-4" />Précédent</Button><Button type="button" variant="outline" size="sm" onClick={() => setPaused(value => !value)}>{paused ? <Play className="mr-1 h-4 w-4" /> : <Pause className="mr-1 h-4 w-4" />}{paused ? 'Reprendre' : 'Pause'}</Button><Button type="button" size="sm" disabled={!canAdvance || eventIndex === events.length - 1} onClick={() => moveTo(eventIndex + 1)}>Suivant<ChevronRight className="ml-1 h-4 w-4" /></Button></div><p className="mt-2 text-center text-xs text-slate-500" aria-live="polite">{paused ? 'Séquence en pause' : 'Le tableau et l’explication sont synchronisés'}</p></div></div>
      </section></div>
  </main>;
}
