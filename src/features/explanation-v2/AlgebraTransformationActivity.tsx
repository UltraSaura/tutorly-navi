import { useMemo, useState } from 'react';
import { buildAlgebraTransformation, gradeAlgebraTransformation, algebraAnswerFeedback } from './algebraTransformations';
import { initialActivityProgress, learningEvidence, type ActivityProgress, type InteractiveActivitySpec } from './activityContract';
import { MathText, MathTextTree } from '@/components/math/MathText';

type Props = {
  spec: Extract<InteractiveActivitySpec, { kind?: 'algebra-transformation' }>;
  progress?: ActivityProgress;
  onProgressChange: (progress: ActivityProgress) => void;
  onComplete: (result: { independent: boolean; attempts: number; hintsUsed: number }) => void;
};
const control = 'min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-50';

function termName(degree: 0 | 1 | 2) { return degree === 2 ? 'tuile x²' : degree === 1 ? 'tuile x' : 'unité'; }

export function AlgebraTransformationActivity({ spec, progress, onProgressChange, onComplete }: Props) {
  const p = progress ?? initialActivityProgress();
  const evidence = learningEvidence(p);
  const [showDemonstration, setShowDemonstration] = useState(false);
  const task = useMemo(() => {
    try { return { value: buildAlgebraTransformation(spec as Parameters<typeof buildAlgebraTransformation>[0]), error: '' }; }
    catch (error) { return { value: null, error: error instanceof Error ? error.message : 'unsupported_algebra_task' }; }
  }, [spec]);
  if (!task.value) return <p role="alert" data-testid="algebra-transform-error">Cette transformation n’est pas prise en charge : {task.error}</p>;
  const value = task.value;
  const update = (patch: Partial<ActivityProgress>) => onProgressChange({ ...p, ...patch });
  const submit = (answer: string) => {
    if (p.completed) return;
    const attempts = p.attempts + 1;
    if (gradeAlgebraTransformation(answer, value)) {
      const independent = attempts === 1 && p.hintsUsed === 0 && !evidence.assisted;
      update({ input: answer, attempts, completed: true, correct: true, feedback: 'Exact. Cette écriture conserve la valeur de l’expression.', learningEvidence: { ...evidence, independent, assisted: evidence.assisted || p.hintsUsed > 0 } });
      onComplete({ independent, attempts, hintsUsed: p.hintsUsed });
    } else {
      update({ input: answer, attempts, correct: false, feedback: algebraAnswerFeedback(answer, value), learningEvidence: { ...evidence, assisted: true } });
    }
  };
  const hint = () => {
    if (p.phaseHints >= value.hints.length || p.completed) return;
    const next = p.phaseHints + 1;
    update({ phaseHints: next, hintsUsed: p.hintsUsed + 1, feedback: value.hints[next - 1], learningEvidence: { ...evidence, assisted: true } });
  };
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); submit(p.input); };
  return <MathTextTree>
    <div className="space-y-4" data-testid="algebra-transformation-activity" data-mode={spec.mode}>
      <p className="rounded-xl bg-teal-50 p-3 leading-7" data-testid="algebra-explanation">{value.explanation}</p>
      <div className="grid min-w-0 max-w-full gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center" aria-label="Tuiles algébriques et transformation">
        <div className="min-w-0 max-w-full rounded-xl border bg-slate-50 p-3"><p className="text-xs font-bold uppercase text-slate-600">Expression de départ</p><p className="mt-2 break-words text-center text-xl font-bold"><MathText>{spec.expression}</MathText></p></div>
        <span className="text-center text-2xl font-black text-teal-700" aria-hidden="true">→</span>
        <div className="min-w-0 max-w-full rounded-xl border bg-white p-3" data-testid="algebra-tile-visual" role="img" aria-label={`Tuiles algébriques : ${value.visualTerms.map(item => `${Math.abs(item.coefficient)} ${termName(item.degree)}${Math.abs(item.coefficient) === 1 ? '' : 's'}`).join(', ')}`}>
          <p className="text-xs font-bold uppercase text-slate-600">Regrouper les mêmes types de tuiles</p>
          <div className="mt-2 flex flex-wrap items-end justify-center gap-2">
            {value.visualTerms.map(({ degree, coefficient }) => <div key={degree} className="flex items-center gap-1" data-degree={degree} data-coefficient={coefficient}>
              {coefficient < 0 && <span className="mr-1 text-lg font-bold text-rose-700">−</span>}
              {Array.from({ length: Math.min(5, Math.abs(coefficient)) }, (_, index) => <span key={index} className={`grid place-items-center rounded border-2 font-bold ${degree === 0 ? 'h-9 w-9 border-amber-600 bg-amber-100' : degree === 1 ? 'h-9 w-16 border-indigo-700 bg-indigo-100' : 'h-12 w-12 border-violet-700 bg-violet-100'}`} aria-hidden="true">{degree === 0 ? '1' : degree === 1 ? 'x' : 'x²'}</span>)}
              {Math.abs(coefficient) > 5 && <span className="text-sm font-bold">× {Math.abs(coefficient)}</span>}
            </div>)}
          </div>
          <p className="mt-2 text-center text-xs text-slate-600">Une tuile x est une quantité x; une unité reste distincte d’un terme en x.</p>
        </div>
      </div>
      {!p.completed ? <form className="space-y-3" onSubmit={onSubmit}>
        <label className="block font-bold" htmlFor={`${spec.id}-answer`}>{value.question}</label>
        <div className="flex flex-wrap gap-2"><input id={`${spec.id}-answer`} aria-label="Transformation algébrique" value={p.input} onChange={event => update({ input: event.target.value })} className="min-h-11 min-w-0 flex-1 rounded-md border px-3" /><button type="submit" className="min-h-11 rounded-xl bg-teal-500 px-5 py-2 font-bold text-slate-950" disabled={!p.input.trim()}>Vérifier</button></div>
        <div className="flex flex-wrap gap-2"><button type="button" className={control} disabled={p.phaseHints >= value.hints.length} onClick={hint}>Indice {p.phaseHints}/{value.hints.length}</button>{p.attempts >= 2 && <button type="button" className={control} aria-expanded={showDemonstration} onClick={() => { if (!showDemonstration) update({ hintsUsed: p.hintsUsed + 1, learningEvidence: { ...evidence, assisted: true } }); setShowDemonstration(current => !current); }}>Voir la démonstration</button>}</div>
        {showDemonstration && <div className="rounded-xl border border-sky-200 bg-sky-50 p-3" data-testid="algebra-guided-demonstration"><p className="font-bold">{spec.expression} = {value.expectedAnswer}</p><p className="mt-1 text-sm">{value.explanation}</p></div>}
        {p.feedback && <p role="status" aria-live="polite" className="rounded-lg bg-amber-50 p-3 text-sm">{p.feedback}</p>}
      </form> : <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4" data-testid="algebra-transformation-complete"><p className="font-bold">Transformation validée : <MathText>{value.result}</MathText></p><p className="mt-1 text-sm">La tuile x², les tuiles x et les unités gardent chacun leur sens.</p></div>}
    </div>
  </MathTextTree>;
}
