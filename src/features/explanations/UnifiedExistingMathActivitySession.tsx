import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { InteractiveActivityHost } from '@/features/explanation-v2/InteractiveActivityHost';
import { InteractiveActivitySchema, initialActivityProgress, type ActivityProgress, type InteractiveActivitySpec } from '@/features/explanation-v2/activityContract';
import type { UnifiedExplainSessionProps } from '@/pages/dev/UnifiedExplainPrototypePage';
import { existingMathActivitySamples } from './unifiedExistingMathActivity';

export function UnifiedExistingMathActivitySession({ initialExpression = '', studentContext, onRetryOriginal }: UnifiedExplainSessionProps) {
  const raw = existingMathActivitySamples[initialExpression.trim()];
  const parsed = InteractiveActivitySchema.safeParse(raw);
  const [progress, setProgress] = useState<ActivityProgress>(initialActivityProgress);
  if (studentContext || !parsed.success) return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5" data-testid="existing-math-activity-unavailable">
    <h2 className="font-bold">{studentContext ? 'Activité approuvée indisponible pour le curriculum de cet élève.' : 'Activité de démonstration indisponible.'}</h2>
    <p className="mt-2 text-sm">{studentContext ? 'Cette activité locale de prototype ne sera pas proposée sans objectif et contenu pédagogique approuvés pour le profil réel.' : 'Le schéma de l’activité ne passe pas sa validation mathématique.'}</p>
    {onRetryOriginal && <Button className="mt-3" onClick={onRetryOriginal}>Retourner à l’exercice</Button>}
  </section>;
  const spec = parsed.data as InteractiveActivitySpec;
  return <main className="min-h-screen bg-[#F7F8FC] px-4 pb-20 pt-6 text-[#17213C]" data-testid="unified-existing-math-activity"><div className="mx-auto max-w-5xl space-y-4">
    <header><p className="text-sm font-bold text-teal-700">Stuwy Explain · activité réutilisée</p><h1 className="mt-1 text-2xl font-extrabold">{spec.title}</h1><p className="mt-2 text-sm">Nous étudions un exemple différent. L’activité interactive existante vérifie chaque manipulation.</p></header>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"><div className="mb-4 rounded-xl bg-teal-50 p-4"><p className="text-xs font-bold uppercase text-teal-800">Explication du professeur</p><p className="mt-2 leading-7">{spec.prompt}</p></div>
      <InteractiveActivityHost spec={spec} progress={progress} onProgressChange={setProgress} onComplete={() => setProgress(current => ({ ...current, completed: true }))} />
      {progress.completed && <div className="mt-4 rounded-xl bg-emerald-50 p-4" data-testid="unified-activity-complete"><p className="font-bold">Tu as terminé la démonstration.</p><p className="mt-1 text-sm">Essaie maintenant l’exercice original sans aide.</p><Button className="mt-3" onClick={onRetryOriginal ?? (() => window.history.back())}>Retourner à l’exercice original</Button></div>}
    </section></div></main>;
}
