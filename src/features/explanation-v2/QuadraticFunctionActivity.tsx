import { useState } from 'react';
import { initialActivityProgress, learningEvidence, type ActivityProgress, type InteractiveActivitySpec } from './activityContract';
import { graphToPixel } from './math';
import { quadraticExpression, quadraticRoots, quadraticValue } from './quadraticFunction';

type Props={spec:Extract<InteractiveActivitySpec,{kind?:'quadratic-function'}>;progress?:ActivityProgress;onProgressChange:(value:ActivityProgress)=>void;onComplete:(result:{independent:boolean;attempts:number;hintsUsed:number})=>void};
const control='min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 disabled:opacity-50';
const PARAMETERS=(value:{a:number;h:number;k:number})=>[value.a,value.h,value.k];

export function QuadraticFunctionActivity({spec,progress,onProgressChange,onComplete}:Props){
  const [predictionOpen,setPredictionOpen]=useState(false);
  const [prediction,setPrediction]=useState('');
  const [observation,setObservation]=useState<{before:number;after:number;correct:boolean}|null>(null);
  const p=progress??initialActivityProgress();const evidence=learningEvidence(p);const current={a:p.slope??1,h:p.x,k:p.y};const target=spec.target as { a: number; h: number; k: number };
  const set=(key:'a'|'h'|'k',value:number)=>{if(p.completed)return;const next={...current,[key]:value};onProgressChange({...p,slope:next.a,x:next.h,y:next.k,correct:null,feedback:''});};
  const matches=PARAMETERS(current).every((value,index)=>value===PARAMETERS(target)[index]);
  const change=(key:'a'|'h'|'k',delta:number)=>{
    if(key!=='a'){set(key,Math.max(-4,Math.min(4,current[key]+delta)));return;}
    const allowed=[-2,-1,1,2],index=allowed.indexOf(current.a);set('a',allowed[Math.max(0,Math.min(allowed.length-1,index+delta))]);
  };
  const attempt=()=>{const attempts=p.attempts+1;if(!matches){onProgressChange({...p,attempts,correct:false,feedback:current.a!==target.a?'Compare l’ouverture de la parabole et son sens : le signe de a détermine si elle s’ouvre vers le haut ou vers le bas.':current.h!==target.h?'Le sommet est décalé horizontalement; ajuste h pour placer son abscisse.':'Le sommet est décalé verticalement; ajuste k pour placer son ordonnée.',learningEvidence:{...evidence,assisted:true}});return;}onProgressChange({...p,attempts,completed:true,correct:true,feedback:'La courbe rejoint la fonction cible. Ses paramètres décrivent bien le sommet et l’ouverture.',learningEvidence:{...evidence,independent:attempts===1&&p.hintsUsed===0&&!evidence.assisted,assisted:evidence.assisted||p.hintsUsed>0}});onComplete({independent:attempts===1&&p.hintsUsed===0&&!evidence.assisted,attempts,hintsUsed:p.hintsUsed});};
  const hint=()=>{if(p.phaseHints>=3||p.completed)return;const hints=['Dans f(x)=a(x−h)²+k, h donne l’abscisse du sommet.','k donne l’ordonnée du sommet; a détermine l’ouverture et l’orientation.','La fonction cible est '+quadraticExpression(target)+'. Compare d’abord son sommet, puis son ouverture.'];onProgressChange({...p,phaseHints:p.phaseHints+1,hintsUsed:p.hintsUsed+1,feedback:hints[p.phaseHints],learningEvidence:{...evidence,assisted:true}});};
  const point=(x:number)=>graphToPixel(x,quadraticValue(current,x));
  const path=Array.from({length:101},(_,index)=>{const x=-5+index/10;const pos=point(x);return `${index?'L':'M'}${pos.x.toFixed(1)},${pos.y.toFixed(1)}`;}).join(' ');
  const vertex=graphToPixel(current.h,current.k);const roots=quadraticRoots(current);
  const start=graphToPixel(-5,0),end=graphToPixel(5,0),top=graphToPixel(0,5),bottom=graphToPixel(0,-5);
  return <div className="space-y-4" data-testid="quadratic-function-activity">
    <p className="rounded-xl bg-teal-50 p-3 leading-7" data-testid="quadratic-explanation">Observe comment les paramètres a, h et k déplacent ou ouvrent la parabole. Le sommet est le point (h ; k), et a commande son orientation et son ouverture.</p>
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center">
      <svg viewBox="0 0 360 360" className="mx-auto block aspect-square w-full max-w-[360px] rounded-xl border bg-white" role="img" aria-label={`Graphique de ${quadraticExpression(current)}`} data-testid="quadratic-graph">
        {Array.from({length:11},(_,index)=><g key={index}><line x1={55+index*25} x2={55+index*25} y1="55" y2="305" stroke="#e2e8f0"/><line x1="55" x2="305" y1={55+index*25} y2={55+index*25} stroke="#e2e8f0"/>{index!==5&&<><text x={55+index*25} y="196" fontSize="10" textAnchor="middle">{index-5}</text><text x="169" y={55+index*25+4} fontSize="10" textAnchor="end">{5-index}</text></>}</g>)}
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="#334155" strokeWidth="2"/><line x1={top.x} y1={top.y} x2={bottom.x} y2={bottom.y} stroke="#334155" strokeWidth="2"/>
        <defs><clipPath id={`quadratic-plot-${spec.id}`}><rect x="55" y="55" width="250" height="250"/></clipPath></defs><path clipPath={`url(#quadratic-plot-${spec.id})`} d={path} fill="none" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" data-testid="quadratic-curve"/><circle cx={vertex.x} cy={vertex.y} r="8" fill="#e8790d" stroke="white" strokeWidth="2" data-testid="quadratic-vertex"/>
        {roots.map((x,index)=>{const rootPoint=graphToPixel(x,0);return Math.abs(x)<=5?<circle key={index} cx={rootPoint.x} cy={rootPoint.y} r="5" fill="#7c3aed" data-testid={`quadratic-root-${index}`}/>:null;})}
      </svg>
      <div className="space-y-3 rounded-xl border bg-slate-50 p-4">
        <p className="text-center text-xl font-extrabold" data-testid="quadratic-current-expression">{quadraticExpression(current)}</p>
        <p className="text-center text-sm text-slate-600">Le point orange représente le sommet. Les points violets représentent les racines réelles visibles.</p>
        {(['a','h','k'] as const).map(key=><div key={key} className="flex items-center justify-between gap-2 rounded-lg bg-white p-2"><span className="font-bold">{key==='a'?'Ouverture a':key==='h'?'Sommet h':'Sommet k'} : <output data-testid={`quadratic-${key}-value`}>{current[key]}</output></span><div className="flex gap-2"><button className={control} disabled={(key==='a'?current.a===-2:current[key]<=-4)||p.completed} onClick={()=>change(key,-1)} aria-label={`Diminuer ${key}`}>−</button><button className={control} disabled={(key==='a'?current.a===2:current[key]>=4)||p.completed} onClick={()=>change(key,1)} aria-label={`Augmenter ${key}`}>+</button></div></div>)}
      </div>
    </div>
    {!p.completed&&<section className="space-y-3 rounded-xl border border-teal-200 bg-teal-50 p-3" data-testid="quadratic-prediction">
      <button type="button" className={control} aria-expanded={predictionOpen} onClick={()=>setPredictionOpen(v=>!v)}>{predictionOpen?'Masquer l’exploration':'Prédire le déplacement du sommet'}</button>
      {predictionOpen&&(!observation?<><p>Si h {current.h<4?'augmente':'diminue'} de 1 et que a et k restent fixes, dans quelle direction se déplace le sommet ?</p>
        <div className="flex flex-wrap gap-2">{['Vers la droite','Vers la gauche','Vers le haut','Ne bouge pas'].map(option=><button type="button" key={option} className={control} aria-pressed={prediction===option} onClick={()=>setPrediction(option)}>{option}</button>)}</div>
        <button type="button" className={control} disabled={!prediction} onClick={()=>{const delta=current.h<4?1:-1;const next=current.h+delta;setObservation({before:current.h,after:next,correct:prediction===(delta===1?'Vers la droite':'Vers la gauche')});onProgressChange({...p,x:next,correct:null,feedback:'',learningEvidence:{...evidence,exposure:true,assisted:true}});}}>Vérifier ma prédiction et observer</button></>:<><p role="status">{observation.correct?'Exact !':'Observe le déplacement horizontal.'} L’abscisse du sommet est passée de {observation.before} à {observation.after}. Son ordonnée n’a pas changé pendant cette transformation.</p><button type="button" className={control} onClick={()=>{setObservation(null);setPrediction('');}}>Nouvelle prédiction</button></>)}
    </section>}
    {!p.completed?<div className="space-y-3"><p className="font-bold">Ajuste la courbe pour représenter <span data-testid="quadratic-target-expression">{quadraticExpression(target)}</span>, puis vérifie.</p><div className="flex flex-wrap gap-2"><button className="min-h-11 rounded-xl bg-teal-500 px-5 py-2 font-bold" onClick={attempt}>Vérifier la parabole</button><button className={control} disabled={p.phaseHints>=3} onClick={hint}>Indice {p.phaseHints}/3</button></div>{p.feedback&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm">{p.feedback}</p>}</div>:<section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4" data-testid="quadratic-function-complete"><p className="font-bold">Sommet : ({target.h} ; {target.k}).</p><p className="mt-1 text-sm">Racines réelles : {quadraticRoots(target).map(value=>Number.isInteger(value)?value:value.toFixed(2)).join(' ; ')||'aucune'}.</p></section>}
  </div>;
}
