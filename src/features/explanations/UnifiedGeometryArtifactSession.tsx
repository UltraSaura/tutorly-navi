import { resolveAdaptiveTeachingPolicy } from './adaptiveTeachingPolicy';
import { geometryConceptSupport } from './geometryAdaptivePedagogy';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { InteractiveActivityHost } from '@/features/explanation-v2/InteractiveActivityHost';
import { InteractiveActivitySchema, initialActivityProgress, type ActivityProgress, type GeometryInteractionSpec } from '@/features/explanation-v2/activityContract';
import type { UnifiedExplainSessionProps } from '@/pages/dev/UnifiedExplainPrototypePage';
import type { UnifiedGeometryTeachingArtifact } from './unifiedTeachingArtifact';
import { geometryTeachingFixtures } from './geometryTeachingFixtures';
import { retrieveApprovedUnifiedGeometryTeachingArtifact, validateImportedUnifiedTeachingArtifact } from './unifiedTeachingArtifactLibrary';

const stage=(artifact:UnifiedGeometryTeachingArtifact,name:'intro'|'checkpoint'|'completion')=>artifact.events.find(event=>event.eventRef===`geometry:${artifact.canonicalExample.family}:${name}`);
export function UnifiedGeometryArtifactSession({initialExpression='',studentContext,originalHomeworkText,onRetryOriginal}:UnifiedExplainSessionProps){
  const expression=originalHomeworkText?.match(/[^\n]*[=<>≤≥][^\n]*/)?.[0]?.trim()??initialExpression;
  const learnerId=studentContext?.learnerId,topicId=studentContext?.topicId,objectiveId=studentContext?.objectiveId,language=studentContext?.language==='en'?'en':'fr';
  const key=[learnerId,topicId,objectiveId,language,expression].join('|');
  const [resolution,setResolution]=useState<{key:string;artifact:UnifiedGeometryTeachingArtifact|null}|null>(null);
  const [progress,setProgress]=useState<ActivityProgress>(initialActivityProgress);
  useEffect(()=>{
    let active=true;
    if(!studentContext){const raw=geometryTeachingFixtures[initialExpression.trim()],checked=raw?validateImportedUnifiedTeachingArtifact(raw):null;setResolution({key,artifact:checked?.artifact?.schemaVersion==='stuwy.unified-teaching.v6'&&!checked.issues.length?checked.artifact:null});return()=>{active=false;};}
    if(!learnerId||!topicId||!objectiveId||!expression){setResolution({key,artifact:null});return()=>{active=false;};}
    setResolution(null);void retrieveApprovedUnifiedGeometryTeachingArtifact({learnerId,topicId,objectiveId,language,originalExpression:expression}).then(result=>{if(active)setResolution({key,artifact:result?.artifact??null});}).catch(()=>{if(active)setResolution({key,artifact:null});});return()=>{active=false;};
  },[key,studentContext,learnerId,topicId,objectiveId,language,expression,initialExpression]);
  const artifact=resolution?.key===key?resolution.artifact:null;
  const parsed=useMemo(()=>artifact?InteractiveActivitySchema.safeParse(artifact.canonicalExample.activity):null,[artifact]);
  const intro=artifact&&stage(artifact,'intro'),checkpoint=artifact&&stage(artifact,'checkpoint'),completion=artifact&&stage(artifact,'completion');
  if(studentContext&&(!resolution||resolution.key!==key))return <section role="status" className="rounded-2xl border bg-white p-5">{language==='fr'?'Recherche d’un contenu géométrique approuvé…':'Looking for approved geometry content…'}</section>;
  if(!artifact||!parsed?.success||(parsed.data as unknown as GeometryInteractionSpec).kind!=='geometry-interaction')return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5" data-testid="geometry-artifact-unavailable"><h2 className="font-bold">{language==='fr'?'Aucun contenu géométrique approuvé et compatible n’est disponible.':'No compatible approved geometry content is available.'}</h2><p className="mt-2 text-sm">{language==='fr'?'Les fixtures de développement ne sont ni importées ni approuvées. Le devoir original reste intact.':'Development fixtures are not imported or approved. Your original homework remains unchanged.'}</p>{onRetryOriginal&&<Button className="mt-3" onClick={onRetryOriginal}>{language==='fr'?'Retourner à l’exercice original':'Return to the original homework'}</Button>}</section>;
  const activity:GeometryInteractionSpec={...(parsed.data as unknown as GeometryInteractionSpec),authoredHints:checkpoint?.hints,authoredRemediation:checkpoint?.remediation?{incorrect:checkpoint.remediation.incorrect,afterRepeatedErrors:checkpoint.remediation.afterRepeatedErrors??checkpoint.remediation.incorrect}:undefined};
  return <main className="min-h-screen bg-[#F7F8FC] px-4 pb-20 pt-6 text-[#17213C]" data-testid="unified-geometry-artifact-session"><div className="mx-auto max-w-5xl space-y-4">
    <header><p className="text-sm font-bold text-teal-700">Stuwy Explain · {artifact.canonicalExample.family}</p><h1 className="mt-1 text-2xl font-extrabold">{activity.title}</h1><p className="mt-2 text-sm">{language==='fr'?'Exemple géométrique pédagogique :':'Geometry teaching example:'} <strong>{artifact.canonicalExample.expression}</strong></p></header>
    {!progress.completed&&intro&&<section className="rounded-2xl border bg-white p-4" data-testid="geometry-authored-intro"><p className="text-xs font-bold uppercase text-teal-800">{language==='fr'?'Explication du professeur':'Teacher explanation'}</p><p className="mt-2 leading-7">{intro.explanation}</p>{language==='fr'&&<p className="mt-2 text-sm" data-testid="geometry-adaptive-support">{geometryConceptSupport(activity.task,resolveAdaptiveTeachingPolicy(studentContext??{},'guided').approach)}</p>}{intro.visualAid&&<p className="mt-2 text-sm text-slate-600">{intro.visualAid.description}</p>}</section>}
    {!progress.completed&&checkpoint&&<section className="rounded-2xl border border-amber-200 bg-amber-50 p-4" data-testid="geometry-authored-checkpoint"><p className="text-xs font-bold uppercase text-amber-800">{language==='fr'?'Question du professeur':'Teacher checkpoint'}</p><p className="mt-2 font-semibold">{checkpoint.question}</p>{checkpoint.visualAid&&<p className="mt-2 text-sm">{checkpoint.visualAid.description}</p>}</section>}
    {!progress.completed&&progress.correct===false&&language==='fr'&&<p className="rounded-xl bg-teal-50 p-3 text-sm" data-testid="geometry-adaptive-remediation">{geometryConceptSupport(activity.task,'concrete')}</p>}
    <InteractiveActivityHost spec={activity as unknown as import('@/features/explanation-v2/activityContract').InteractiveActivitySpec} progress={progress} onProgressChange={setProgress} onComplete={()=>setProgress(current=>({...current,completed:true}))}/>
    {progress.completed&&completion&&<section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4" data-testid="geometry-authored-completion"><p className="font-bold">{completion.explanation}</p>{completion.visualAid&&<p className="mt-2 text-sm">{completion.visualAid.description}</p>}<p className="mt-3 text-sm">{language==='fr'?'Essaie maintenant ton devoir original seul.':'Now retry the original homework independently.'}</p><Button className="mt-3" onClick={onRetryOriginal??(()=>window.history.back())}>{language==='fr'?'Retourner à l’exercice original':'Return to the original homework'}</Button></section>}
  </div></main>;
}
