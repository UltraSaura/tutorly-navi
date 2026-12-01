import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PageMeta } from '@/components/seo/PageMeta';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, Pause, Play, RotateCcw } from 'lucide-react';
import { buildMultiplicationEngine, type MultiplicationDigitStep } from '@/utils/unifiedMultiplicationEngine';

type Phase = 0 | 1 | 2 | 3 | 4 | 5;

const similarExample = {
  expression: '33 × 4',
  grade: 'CM1',
  language: 'fr',
  country: 'FR',
  curriculum: 'cycle-3',
  teachingMethod: 'place-value-column',
} as const;

const phases: Record<Phase, { title: string; explanation: string; activeColumn: 'none' | 'units' | 'tens'; boardLabel: string }> = {
  0: {
    title: 'Regardons un exemple différent',
    explanation: 'Nous allons apprendre la méthode avec 33 × 4, puis tu retourneras à ton exercice original.',
    activeColumn: 'none',
    boardLabel: 'Préparation',
  },
  1: {
    title: 'Commençons par les unités',
    explanation: 'Je regarde le chiffre des unités : 3 × 4. Combien font 3 × 4 ?',
    activeColumn: 'units',
    boardLabel: 'Point de contrôle · unités',
  },
  2: {
    title: 'Plaçons le résultat des unités',
    explanation: '3 × 4 = 12. J’écris 2 dans la colonne des unités et je retiens 1 dizaine.',
    activeColumn: 'units',
    boardLabel: 'Résultat des unités',
  },
  3: {
    title: 'Passons aux dizaines',
    explanation: 'Je calcule 3 × 4 dizaines, puis j’ajoute la dizaine retenue. Combien font 12 + 1 ?',
    activeColumn: 'tens',
    boardLabel: 'Point de contrôle · dizaines',
  },
  4: {
    title: 'Assemblons les deux colonnes',
    explanation: '12 + 1 = 13 dizaines. Les unités et les dizaines donnent maintenant 132.',
    activeColumn: 'tens',
    boardLabel: 'Résultat construit',
  },
  5: {
    title: 'Méthode terminée',
    explanation: 'Tu as suivi les colonnes, les unités puis les dizaines. Cette méthode peut t’aider à refaire ton exercice original.',
    activeColumn: 'none',
    boardLabel: 'Terminé',
  },
};

const hints: Record<1 | 3, [string, string]> = {
  1: ['Regarde le chiffre dans la colonne des unités.', '3 groupes de 4 font 12.'],
  3: ['La dizaine retenue est déjà indiquée au-dessus.', '12 + 1 = 13.'],
};

function UnifiedMathBoard({ phase }: { phase: Phase }) {
  const engine = buildMultiplicationEngine(33, 4);
  const activeColumn = phases[phase].activeColumn;
  const completedSteps = phase === 0 || phase === 1 ? 0 : phase === 2 || phase === 3 ? 1 : engine.digitSteps.length;
  const columns = Math.max(engine.multiplicandDigits.length, engine.resultDigitsByPosition ? Object.keys(engine.resultDigitsByPosition).length : 0, 3);
  const visibleSteps = engine.digitSteps.slice(0, completedSteps);
  const visibleResult: Record<number, number> = {};
  visibleSteps.forEach(step => { visibleResult[step.resultPosition] = step.writtenDigit; });
  if (completedSteps === engine.digitSteps.length) {
    const finalCarry = engine.digitSteps.at(-1)?.outgoingCarry || 0;
    if (finalCarry > 0) visibleResult[engine.multiplicandDigits.length] = finalCarry;
  }
  const gridStyle = { gridTemplateColumns: `2.25rem repeat(${columns}, minmax(2.5rem, 3.5rem))` };
  const cellForPosition = (position: number, content: ReactNode, className = '') => (
    <span key={position} className={cn('flex min-h-10 items-center justify-center rounded-lg', className)}>{content}</span>
  );
  const carrySteps = new Map<number, MultiplicationDigitStep>();
  visibleSteps.forEach(step => {
    if (step.outgoingCarry > 0 && step.carryPosition < engine.multiplicandDigits.length) carrySteps.set(step.carryPosition, step);
  });

  return (
    <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner dark:border-sky-900 dark:bg-sky-950/30" data-testid="unified-math-board">
      <div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200">
        <span>{phases[phase].boardLabel}</span><span aria-label="Exemple similaire">33 × 4</span>
      </div>
      <div className="mx-auto max-w-sm overflow-hidden rounded-xl bg-white px-3 py-5 shadow-sm dark:bg-slate-950 sm:px-5">
        <div className="grid items-end gap-1 text-center text-xs text-slate-500" style={gridStyle}>
          <span />
          {Array.from({ length: columns }, (_, index) => {
            const position = columns - index - 1;
            const label = position === 0 ? 'unités' : position === 1 ? 'dizaines' : position === 2 ? 'centaines' : '';
            return <span key={position} className={cn('rounded px-1 py-1', (activeColumn === 'units' && position === 0 || activeColumn === 'tens' && position === 1) && 'bg-amber-100 font-bold text-amber-900')}>{label}</span>;
          })}
        </div>
        <div className="grid gap-1 text-center font-mono text-2xl font-bold text-slate-900 dark:text-slate-100" style={gridStyle} aria-label="Multiplication posée">
          <span />
          {Array.from({ length: columns }, (_, index) => {
            const position = columns - index - 1;
            const digitIndex = engine.multiplicandDigits.length - 1 - position;
            const digit = digitIndex >= 0 ? engine.multiplicandDigits[digitIndex] : '';
            return cellForPosition(position, digit, (activeColumn === 'units' && position === 0 || activeColumn === 'tens' && position === 1) ? 'bg-amber-100 text-amber-950' : '');
          })}
          <span className="text-xl font-sans font-normal text-slate-500">×</span>
          {Array.from({ length: columns }, (_, index) => {
            const position = columns - index - 1;
            const digitIndex = engine.multiplierDigits.length - 1 - position;
            const digit = digitIndex >= 0 ? engine.multiplierDigits[digitIndex] : '';
            return cellForPosition(position, digit, activeColumn === 'units' && position === 0 ? 'bg-amber-100 text-amber-950' : '');
          })}
        </div>
        <div className="my-2 border-t-2 border-slate-400 dark:border-slate-600" />
        <div className="grid gap-1 text-center font-mono text-sm font-bold text-slate-600 dark:text-slate-300" style={gridStyle} aria-label="Retenues de multiplication">
          <span />
          {Array.from({ length: columns }, (_, index) => {
            const position = columns - index - 1;
            const carry = carrySteps.get(position);
            const consumed = carry?.consumedCarry === false && completedSteps > (carry ? engine.digitSteps.indexOf(carry) + 1 : 0);
            return cellForPosition(position, carry ? <span className={cn(consumed && 'line-through opacity-50')} title={consumed ? 'Retenue consommée' : 'Retenue active'}>{carry.outgoingCarry}</span> : '');
          })}
        </div>
        <div className="grid gap-1 text-center font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-300" style={gridStyle}>
          <span />
          {Array.from({ length: columns }, (_, index) => {
            const position = columns - index - 1;
            return cellForPosition(position, visibleResult[position] ?? '', visibleResult[position] !== undefined ? 'bg-emerald-100 text-emerald-900' : '');
          })}
        </div>
        {phase >= 4 && <p className="mt-3 text-center text-sm font-medium text-emerald-800 dark:text-emerald-200">3 × 4 + 1 = 13 dizaines · 33 × 4 = 132</p>}
      </div>
    </div>
  );
}

export default function UnifiedExplainPrototypePage() {
  const [phase, setPhase] = useState<Phase>(0);
  const [paused, setPaused] = useState(false);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [guided, setGuided] = useState(false);

  const checkpoint = phase === 1 || phase === 3;
  const canAdvance = !checkpoint || feedback?.startsWith('Correct') === true;
  const currentHint = checkpoint ? hints[phase][Math.min(hintLevel, 2) - 1] : null;
  const progress = useMemo(() => `${phase} / 5`, [phase]);

  useEffect(() => {
    if (checkpoint) setPaused(true);
  }, [checkpoint]);

  const moveTo = (nextPhase: Phase) => {
    setPhase(nextPhase);
    setAnswer('');
    setFeedback(null);
    setHintLevel(0);
    setAttempts(0);
    setGuided(false);
    setPaused(nextPhase === 1 || nextPhase === 3);
  };

  const submitAnswer = () => {
    const expected = phase === 1 ? '12' : '13';
    const normalized = answer.trim().replace(/\s/g, '');
    if (normalized === expected) {
      setFeedback(`Correct : ${expected}. On peut continuer.`);
      setPaused(false);
      return;
    }
    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);
    setFeedback(phase === 1 ? 'Pas encore. Compte 3 groupes de 4.' : 'Pas encore. N’oublie pas la dizaine retenue : 12 + 1.');
    if (nextAttempts >= 2) setGuided(true);
  };

  const requestHint = () => setHintLevel(level => Math.min(2, level + 1));

  return (
    <main className="min-h-screen bg-[#F7F8FC] px-4 pb-24 pt-6 text-[#17213C] dark:bg-slate-950 dark:text-slate-100">
      <PageMeta title="Stuwy Explain · Prototype unifié" description="Prototype Stuwy Explain avec explication et animation synchronisées." />
      <div className="mx-auto max-w-5xl">
        <header className="mb-5">
          <p className="text-sm font-bold text-[#087F68]">Prototype phase 1 · Stuwy Explain</p>
          <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Une seule explication, du calcul à l’essai</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#667085] dark:text-slate-300">Nous travaillons avec un exemple différent : <strong>33 × 4</strong>. Le tableau, l’explication et tes questions avancent ensemble. Ton exercice original reste confidentiel.</p>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6" data-testid="unified-explain-prototype">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Exemple similaire · {similarExample.grade} · {similarExample.language.toUpperCase()}</p>
              <h2 className="mt-1 text-xl font-bold">{phases[phase].title}</h2>
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-800 dark:bg-teal-950/40 dark:text-teal-200">Étape {progress}</span>
          </div>

          <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-label="Progression de l’explication" role="progressbar" aria-valuemin={0} aria-valuemax={5} aria-valuenow={phase}>
            <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${(phase / 5) * 100}%` }} />
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
            <div className="order-2 space-y-4 lg:order-1">
              <div className="rounded-xl border border-teal-100 bg-teal-50 p-4 dark:border-teal-900 dark:bg-teal-950/30">
                <p className="text-xs font-bold uppercase tracking-wide text-teal-800 dark:text-teal-200">Explication du professeur</p>
                <p className="mt-2 text-base leading-7 text-slate-800 dark:text-slate-100" data-testid="unified-teacher-text">{phases[phase].explanation}</p>
              </div>

              {checkpoint && phase < 5 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30" data-testid="unified-checkpoint">
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">À toi</p>
                  <h3 className="mt-2 font-bold">{phase === 1 ? 'Combien font 3 × 4 ?' : 'Combien font 12 + 1 ?'}</h3>
                  <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); submitAnswer(); }}>
                    <input aria-label="Ta réponse" inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-amber-300 bg-white px-3 text-slate-900" placeholder="Ta réponse" />
                    <Button type="submit" disabled={!answer.trim()}>Valider</Button>
                  </form>
                  {feedback && <p role="status" className={cn('mt-3 text-sm font-medium', feedback.startsWith('Correct') ? 'text-emerald-700' : 'text-rose-700')} data-testid="unified-feedback">{feedback}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={requestHint}><Lightbulb className="mr-1 h-4 w-4" />Indice {hintLevel > 0 ? `(${hintLevel}/2)` : ''}</Button>
                    {guided && <span className="rounded-md bg-white px-3 py-2 text-sm text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-200" data-testid="guided-demonstration">Démonstration guidée : {phase === 1 ? '3 + 3 + 3 + 3 = 12.' : '12 + 1 = 13.'}</span>}
                  </div>
                  {currentHint && <p className="mt-2 text-sm text-amber-900 dark:text-amber-100" data-testid="unified-hint">{currentHint}</p>}
                </div>
              )}

              {phase === 5 && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30" data-testid="unified-complete"><div className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-700" /><div><h3 className="font-bold">Méthode terminée</h3><p className="mt-1 text-sm leading-6">Tu peux maintenant retourner à ton exercice original et essayer seul.</p></div></div><Button type="button" className="mt-4 w-full" onClick={() => window.history.back()}>Retourner à mon exercice original</Button></div>}
            </div>

            <div className="order-1 lg:order-2">
              <UnifiedMathBoard phase={phase} />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Contrôles de l’explication">
                <Button type="button" variant="outline" size="sm" onClick={() => moveTo(0)}><RotateCcw className="mr-1 h-4 w-4" />Rejouer</Button>
                <Button type="button" variant="outline" size="sm" disabled={phase === 0} onClick={() => moveTo((phase - 1) as Phase)}><ChevronLeft className="mr-1 h-4 w-4" />Précédent</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setPaused(value => !value)}>{paused ? <Play className="mr-1 h-4 w-4" /> : <Pause className="mr-1 h-4 w-4" />}{paused ? 'Reprendre' : 'Pause'}</Button>
                <Button type="button" size="sm" disabled={phase === 5 || !canAdvance} onClick={() => moveTo((phase + 1) as Phase)}>Suivant<ChevronRight className="ml-1 h-4 w-4" /></Button>
              </div>
              <p className="mt-2 text-center text-xs text-slate-500" aria-live="polite">{paused ? 'Séquence en pause' : 'Le tableau et l’explication sont synchronisés'}</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
