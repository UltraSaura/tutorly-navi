import { graphConceptSupport } from './adaptiveGraphPedagogy';
import { algebraConceptSupport } from './adaptiveAlgebraPedagogy';
import { resolveAdaptiveTeachingPolicy } from './adaptiveTeachingPolicy';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { InteractiveActivityHost } from '@/features/explanation-v2/InteractiveActivityHost';
import { InteractiveActivitySchema, initialActivityProgress, learningEvidence, type ActivityProgress } from '@/features/explanation-v2/activityContract';
import { isPhase7ExplanationExpression } from '@/features/explanations/unifiedPhase7Routing';
import type { UnifiedExplainSessionProps } from '@/pages/dev/UnifiedExplainPrototypePage';
import type { UnifiedPhase7TeachingArtifact } from './unifiedTeachingArtifact';
import { retrieveApprovedUnifiedPhase7TeachingArtifact, validateImportedUnifiedTeachingArtifact } from './unifiedTeachingArtifactLibrary';
import { phase7ArtifactMatchesOriginal } from './unifiedPhase7Artifact';
import { phase7TeachingFixtures } from './phase7TeachingFixtures';
const eventRef = (artifact:UnifiedPhase7TeachingArtifact,stage:'intro'|'checkpoint'|'completion') => artifact.events.find(event=>event.eventRef===`phase7:${artifact.canonicalExample.family}:${stage}`);

export function UnifiedPhase7ArtifactSession({ initialExpression='', studentContext, originalHomeworkText, onRetryOriginal }:UnifiedExplainSessionProps) {
  const originalExpression = originalHomeworkText?.match(/[^\n]*[=<>≤≥][^\n]*/)?.[0]?.trim() ?? initialExpression;
  const learnerId=studentContext?.learnerId,topicId=studentContext?.topicId,objectiveId=studentContext?.objectiveId;
  const language=studentContext?.language==='en'?'en':'fr';
  const lookupKey=[learnerId,topicId,objectiveId,language,originalExpression].join('|');
  const [resolution,setResolution]=useState<{key:string;artifact:UnifiedPhase7TeachingArtifact|null}|null>(null);
  const [progress,setProgress]=useState<ActivityProgress>(initialActivityProgress);
  const [hintIndex,setHintIndex]=useState(0);
  useEffect(()=>{
    let active=true;
    if(!studentContext){
      const local=phase7TeachingFixtures[initialExpression.trim()];
      const checked=local?validateImportedUnifiedTeachingArtifact(local):null;
      setResolution({key:lookupKey,artifact:checked?.artifact?.schemaVersion==='stuwy.unified-teaching.v5'&&!checked.issues.length?checked.artifact:null});
      return()=>{active=false;};
    }
    if(!learnerId||!topicId||!objectiveId||!originalExpression){setResolution({key:lookupKey,artifact:null});return()=>{active=false;};}
    setResolution(null);
    void retrieveApprovedUnifiedPhase7TeachingArtifact({learnerId,topicId,objectiveId,language,originalExpression})
      .then(result=>{if(active)setResolution({key:lookupKey,artifact:result?.artifact??null});})
      .catch(()=>{if(active)setResolution({key:lookupKey,artifact:null});});
    return()=>{active=false;};
  },[lookupKey,studentContext,learnerId,topicId,objectiveId,language,originalExpression,initialExpression]);
  const artifact=resolution?.key===lookupKey?resolution.artifact:null;
  const parsed=useMemo(()=>artifact?InteractiveActivitySchema.safeParse(artifact.canonicalExample.activity):null,[artifact]);
  const authored=artifact&&parsed?.success?artifact:null;
  const activity=parsed?.success?parsed.data:null;
  const intro=authored?eventRef(authored,'intro'):null;
  const checkpoint=authored?eventRef(authored,'checkpoint'):null;
  const completion=authored?eventRef(authored,'completion'):null;
  const unsafe=Boolean(studentContext&&authored&&!phase7ArtifactMatchesOriginal(authored,originalExpression));
  const french=language==='fr';
  if(studentContext&&(!resolution||resolution.key!==lookupKey))return <section role="status" className="rounded-2xl border bg-white p-5">{french?'Recherche d’un contenu pédagogique approuvé…':'Looking for approved teaching content…'}</section>;
  if(!authored||!activity||unsafe)return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-slate-900" data-testid="phase7-artifact-unavailable">
    <h2 className="font-bold">{french?'Aucun contenu approuvé compatible n’est disponible.':'No compatible approved teaching content is available.'}</h2>
    <p className="mt-2 text-sm">{french?'Les exemples de développement ne sont jamais présentés comme des leçons approuvées. Le devoir original reste intact.':'Development examples are not presented as approved lessons. Your original homework remains unchanged.'}</p>
    {onRetryOriginal&&<Button className="mt-3" onClick={onRetryOriginal}>{french?'Retourner à l’exercice original':'Return to the original exercise'}</Button>}
  </section>;
  const hints=checkpoint?.hints??[];
  const kind=activity.kind;
  const mode='mode' in activity && typeof activity.mode==='string'?activity.mode:undefined;
  const approach=resolveAdaptiveTeachingPolicy(studentContext??{},progress.correct===false?'intensive':'guided').approach;
  const concept=french?(algebraConceptSupport(kind,mode,approach)??graphConceptSupport(kind,approach)):null;
  return <main className="min-h-screen bg-[#F7F8FC] px-4 pb-20 pt-6 text-[#17213C]" data-testid="unified-phase7-artifact-session">
    <div className="mx-auto max-w-5xl space-y-4">
      <header><p className="text-sm font-bold text-teal-700">Stuwy Explain · {artifact.canonicalExample.family}</p><h1 className="mt-1 text-2xl font-extrabold">{activity.title}</h1><p className="mt-2 text-sm">{french?'Exemple pédagogique différent :':'A different teaching example:'} <strong>{artifact.canonicalExample.expression}</strong></p></header>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        {!progress.completed&&intro&&<div className="mb-4 rounded-xl bg-teal-50 p-4" data-testid="phase7-authored-intro"><p className="text-xs font-bold uppercase text-teal-800">{french?'Explication du professeur':'Teacher explanation'}</p><p className="mt-2 leading-7">{intro.explanation}</p>{concept&&<p className="mt-2 text-sm" data-testid="phase7-adaptive-algebra-support">{concept}</p>}{intro.visualAid&&<p className="mt-2 text-sm">{intro.visualAid.description}</p>}</div>}
        {!progress.completed&&checkpoint&&<div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4" data-testid="phase7-authored-checkpoint"><p className="text-xs font-bold uppercase text-amber-800">{french?'Question du professeur':'Teacher checkpoint'}</p><p className="mt-2 font-semibold">{checkpoint.question}</p>{checkpoint.visualAid&&<p className="mt-2 text-sm">{checkpoint.visualAid.description}</p>}
          {hints.length>0&&<div className="mt-3"><Button type="button" size="sm" variant="outline" disabled={hintIndex>=hints.length} onClick={()=>{setHintIndex(i=>i+1);setProgress(current=>({...current,hintsUsed:current.hintsUsed+1,learningEvidence:{...learningEvidence(current),assisted:true}}));}}>{french?'Indice':'Hint'} {hintIndex}/{hints.length}</Button>{hintIndex>0&&<p className="mt-2 text-sm" data-testid="phase7-authored-hint">{hints[hintIndex-1]}</p>}</div>}
          {progress.correct===false&&progress.attempts>0&&<p className="mt-3 rounded bg-white p-3 text-sm" data-testid="phase7-authored-remediation">{progress.attempts>=2?checkpoint.remediation?.afterRepeatedErrors:checkpoint.remediation?.incorrect}</p>}
        </div>}
        <InteractiveActivityHost spec={activity} progress={progress} onProgressChange={setProgress} onComplete={()=>setProgress(current=>({...current,completed:true}))}/>
        {progress.completed&&completion&&<div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4" data-testid="phase7-authored-completion"><p className="font-bold">{completion.explanation}</p>{completion.visualAid&&<p className="mt-2 text-sm">{completion.visualAid.description}</p>}</div>}
        {progress.completed&&<div className="mt-4 rounded-xl bg-emerald-50 p-4"><p className="font-bold">{french?'La méthode est terminée. Essaie maintenant seul.':'The method is complete. Try the original problem independently.'}</p><Button className="mt-3" onClick={onRetryOriginal??(()=>window.history.back())}>{french?'Retourner à l’exercice original':'Return to the original homework'}</Button></div>}
      </section>
    </div>
  </main>;
}
