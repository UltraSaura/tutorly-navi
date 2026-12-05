import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CompactMathStepper } from '@/components/math/CompactMathStepper';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SubtractionVisualGuide } from '@/features/explanations/SubtractionVisualGuide';
import { advanceTutorStep, continueAfterDemonstration, demonstrateTutorStep, resumeWithSupport, createInteractiveTutorSession, createInteractiveTutorSessionForPractice, demonstrateCorrectionMethod, isTransferStage, requestTutorHint, retryTutorQuestion, submitTutorResponse, type TutorPracticeStage } from '@/features/explanations/interactiveTutorSession';
import { restoreStudentSession, saveStudentSession, type StudentSessionTab } from '@/features/explanations/studentSessionPersistence';
import type { GroupedRetryPractice } from '@/types/chat';
import { extractExpressionFromText } from '@/utils/mathStepper/parser';
import { detectOperationType } from '@/utils/operationTypeDetector';

export function InteractiveMathAnimation({ expression }: { expression: string }) {
  return <CompactMathStepper expression={expression} className="text-sm" />;
}

function buildPracticeStages(practice: GroupedRetryPractice, language: 'fr' | 'en'): TutorPracticeStage[] {
  const french = language === 'fr';
  const expression = practice.similarProblem;
  const operation = detectOperationType(expression).type;
  const labels = french
    ? ({ addition: 'addition', subtraction: 'soustraction', multiplication: 'multiplication', division: 'division' } as const)[operation] || 'calcul'
    : ({ addition: 'addition', subtraction: 'subtraction', multiplication: 'multiplication', division: 'division' } as const)[operation] || 'calculation';
  const method = operation === 'subtraction'
    ? (french ? 'Quelle action aide si le chiffre du haut est trop petit ?' : 'What helps when the top digit is too small?')
    : operation === 'multiplication'
      ? (french ? 'Quelle représentation convient à cette multiplication ?' : 'Which representation fits this multiplication?')
      : operation === 'addition'
        ? (french ? 'Que faut-il aligner avant de regrouper ?' : 'What must you align before regrouping?')
        : (french ? 'Que faut-il vérifier dans un partage en groupes ?' : 'What should you check when sharing into groups?');
  const methodAnswers = operation === 'subtraction'
    ? (french ? ['échanger', 'emprunt', 'dizaine'] : ['exchange', 'borrow', 'place value'])
    : operation === 'multiplication'
      ? (french ? ['groupes', 'produits partiels'] : ['groups', 'partial products'])
      : operation === 'addition'
        ? (french ? ['rangs', 'unités', 'aligner'] : ['place values', 'units', 'align'])
        : (french ? ['groupes', 'reste'] : ['groups', 'remainder']);
  const check = practice.understandingCheck;
  const intermediateQuestion = operation === 'subtraction'
    ? (french ? `Avant de soustraire dans ${expression}, que fais-tu si le chiffre du haut est trop petit ?` : `Before subtracting in ${expression}, what do you do if the top digit is too small?`)
    : operation === 'multiplication'
      ? (french ? `Dans ${expression}, comment construis-tu le calcul intermédiaire ?` : `In ${expression}, how do you build the intermediate calculation?`)
      : operation === 'addition'
        ? (french ? `Dans ${expression}, que fais-tu après avoir aligné les rangs ?` : `In ${expression}, what do you do after aligning the place values?`)
        : (french ? `Dans ${expression}, comment avances-tu dans les groupes ?` : `In ${expression}, how do you work through the groups in ${expression}?`);
  const intermediateAnswers = operation === 'subtraction'
    ? (french ? ['échanger', 'emprunt', 'dizaine'] : ['exchange', 'borrow', 'place value'])
    : operation === 'multiplication'
      ? (french ? ['groupes', 'produits partiels'] : ['groups', 'partial products'])
      : operation === 'addition'
        ? (french ? ['regrouper', 'unités', 'retenue'] : ['regroup', 'units', 'carry'])
        : (french ? ['groupes', 'colonne'] : ['groups', 'column']);
  return [
    {
      question: french ? `Quelle opération reconnais-tu dans ${expression} ?` : `Which operation do you recognize in ${expression}?`,
      acceptedAnswers: [labels, operation === 'multiplication' ? 'fois' : operation],
      choices: french ? [labels, 'une addition', 'une division'] : [labels, 'an addition', 'a division'],
      feedback: french ? `Oui. Nous allons apprendre la méthode de ${labels} avec cet exemple différent.` : `Yes. We will learn the ${labels} method with this different example.`,
      hints: [french ? `Regarde le signe de ${expression}.` : `Look at the sign in ${expression}.`, french ? `Le signe indique une ${labels}.` : `The sign indicates ${labels}.`],
      demonstration: french ? `Regardons ${expression} avec l'animation, puis tu répondras à la question suivante.` : `Let us watch ${expression} in the animation, then answer the next question.`,
    },
    {
      question: method,
      acceptedAnswers: methodAnswers,
      choices: operation === 'subtraction'
        ? (french ? ['Échanger un rang', 'Partager en groupes', 'Comparer des angles'] : ['Exchange a place value', 'Share into groups', 'Compare angles'])
        : operation === 'multiplication'
          ? (french ? ['Des groupes égaux', 'Un échange de rang', 'Une comparaison'] : ['Equal groups', 'A place-value exchange', 'A comparison'])
          : undefined,
      feedback: french ? 'Bonne méthode. Explique maintenant ce que tu dois vérifier.' : 'Good method. Now explain what you need to check.',
      hints: [practice.animationSteps?.[1]?.explanation || practice.method, french ? 'Relie ta réponse aux nombres de cet exemple.' : 'Relate your answer to the numbers in this example.'],
      demonstration: french ? `Observe la démonstration de ${expression}, puis reprends la question.` : `Watch the demonstration of ${expression}, then retry the question.`,
    },
    {
      question: intermediateQuestion,
      acceptedAnswers: intermediateAnswers,
      feedback: french ? 'Oui. Cette étape correspond aux nombres visibles dans l’exemple.' : 'Yes. That step matches the numbers visible in the example.',
      hints: [practice.animationSteps?.[1]?.explanation || practice.method, practice.animationSteps?.[2]?.explanation || practice.method],
      demonstration: french ? `Observe le changement des nombres dans l’animation de ${expression}.` : `Watch the numbers change in the animation for ${expression}.`,
    },
    {
      question: check?.question || (french ? `Que dois-tu vérifier dans ${expression} ?` : `What should you check in ${expression}?`),
      acceptedAnswers: check ? [check.correctChoice] : [french ? 'résultat' : 'result'],
      choices: check?.choices,
      feedback: check?.explanation || (french ? 'Vérifie les étapes de cet exemple différent.' : 'Check the steps in this different example.'),
      hints: [french ? 'Relis la méthode et les rangs.' : 'Review the method and place values.', practice.method],
      demonstration: french ? `Regarde encore une fois les étapes animées de ${expression}.` : `Watch the animated steps for ${expression} once more.`,
    },
  ];
}

function DynamicPracticeSession({ practice, language, onRetryOriginal }: {
  practice: GroupedRetryPractice;
  language: 'fr' | 'en';
  onRetryOriginal?: () => void;
}) {
  const isFrench = language === 'fr';
  const animationExpression = extractExpressionFromText(practice.similarProblem);
  const hasMathAnimation = Boolean(animationExpression && detectOperationType(animationExpression).type !== 'unknown');
  const stages = buildPracticeStages(practice, language);
  const storageKey = `stuwy-interactive-practice:${practice.similarProblem}:${language}`;
  const [initial] = useState(() => typeof window === 'undefined' ? null : restoreStudentSession(window.sessionStorage, storageKey));
  const [session, setSession] = useState(() => initial?.session?.practiceStages ? initial.session : createInteractiveTutorSessionForPractice({ expression: practice.similarProblem, stages }));
  const [answer, setAnswer] = useState(initial?.answer || '');
  const [tab, setTab] = useState<StudentSessionTab>(initial?.tab || 'teacher');
  const stage = session.practiceStages?.[session.step];
  const demonstration = session.state === 'demonstrate';
  useEffect(() => { saveStudentSession(window.sessionStorage, storageKey, session, answer, tab); }, [storageKey, session, answer, tab]);
  const submit = () => { setSession(current => submitTutorResponse(current, answer)); setAnswer(''); };

  return <section id="student-session" data-testid="interactive-student-session" className="min-w-0 rounded-xl border border-teal-200 bg-white p-3 dark:bg-slate-950">
    <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="font-bold">À toi de jouer</h3><p className="text-xs text-muted-foreground">{isFrench ? 'Exemple différent · réponds à chaque question' : 'Different example · answer each question'}</p></div>
      <span className="text-xs text-muted-foreground">{Math.min(session.completedSteps.length, stages.length)} / {stages.length}</span>
    </header>
    <Tabs value={tab} onValueChange={value => setTab(value as StudentSessionTab)}>
      <TabsList className={`grid h-auto w-full ${hasMathAnimation ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <TabsTrigger value="teacher" className="min-h-11 whitespace-normal">Mon professeur</TabsTrigger>
        {hasMathAnimation && <TabsTrigger value="animation" className="min-h-11 whitespace-normal">Animation</TabsTrigger>}
      </TabsList>
      <TabsContent value="teacher" data-testid="teacher-tab" className="mt-3">
        <p className="mb-3 font-semibold" data-testid="dynamic-example-expression">{practice.similarProblem}</p>
        <div className="mb-3" aria-label="Progression de l’exercice"><div className="mb-1 flex justify-between text-xs text-slate-600 dark:text-slate-300"><span>{isFrench ? 'Étapes réussies' : 'Completed steps'}</span><span>{session.completedSteps.length} / {stages.length}</span></div><div role="progressbar" aria-label="Progression de l’exercice" aria-valuemin={0} aria-valuemax={stages.length} aria-valuenow={session.completedSteps.length} className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full rounded-full bg-teal-500 transition-[width]" style={{ width: `${Math.min(100, (session.completedSteps.length / stages.length) * 100)}%` }} /></div></div>
        {animationExpression && detectOperationType(animationExpression).type === 'subtraction' && <SubtractionVisualGuide session={session} />}
        {session.feedback && !session.canAdvance && <p role="status" aria-live="polite" className="mb-3">{session.feedback}</p>}
        {demonstration ? <div data-testid="twocards-learning-surface" className="space-y-3"><h4 className="font-semibold">{isFrench ? 'Comment ?' : 'How?'}</h4><p>{stage?.demonstration}</p><Button type="button" className="h-auto min-h-11 w-full whitespace-normal" onClick={() => setSession(current => continueAfterDemonstration(current))}>{isFrench ? 'À moi d’essayer' : 'Let me try'}</Button></div> : session.state === 'complete' ? <div data-testid="completion-screen" className="space-y-3 rounded-lg bg-teal-50 p-3 dark:bg-teal-950/30"><h4 className="font-bold">{isFrench ? 'Exercice terminé !' : 'Exercise complete!'}</h4><p>{isFrench ? 'Bravo : tu as suivi la méthode sur un exemple différent.' : 'Great: you followed the method on a different example.'}</p><dl className="grid grid-cols-2 gap-2 text-sm"><div><dt className="text-slate-600 dark:text-slate-300">{isFrench ? 'Étapes réussies' : 'Completed steps'}</dt><dd className="font-semibold">{session.completedSteps.length} / {stages.length}</dd></div><div><dt className="text-slate-600 dark:text-slate-300">{isFrench ? 'Essais' : 'Attempts'}</dt><dd className="font-semibold">{session.attempts.length}</dd></div></dl><p className="text-xs text-slate-600 dark:text-slate-300">{isFrench ? 'Cette activité ne révèle pas la réponse de ton exercice original.' : 'This activity does not reveal the answer to your original exercise.'}</p>{onRetryOriginal && <Button type="button" className="w-full" onClick={onRetryOriginal}>{isFrench ? 'Retourner à mon exercice original' : 'Return to my original exercise'}</Button>}</div> : <form onSubmit={event => { event.preventDefault(); submit(); }} className="space-y-3">
          {stage && <h4 data-testid="active-question" className="font-semibold" aria-live="polite">{stage.question}</h4>}
          {stage?.choices && <div className="grid gap-2">{stage.choices.map(choice => <Button key={choice} type="button" variant="outline" className="h-auto min-h-11 whitespace-normal text-left" onClick={() => setAnswer(choice)}>{choice}</Button>)}</div>}
          <label className="block text-sm">{isFrench ? 'Ta réponse' : 'Your answer'}<input aria-label={isFrench ? 'Ta réponse' : 'Your answer'} value={answer} onChange={event => setAnswer(event.target.value)} className="mt-1 h-11 w-full rounded-md border bg-background px-3" autoComplete="off" /></label>
          <div className="grid gap-2 sm:grid-cols-2"><Button type="submit" disabled={!answer.trim()}>{isFrench ? 'Valider ma réponse' : 'Check my answer'}</Button><Button type="button" variant="outline" onClick={() => setSession(current => requestTutorHint(current))}>{isFrench ? 'Un indice' : 'Hint'}</Button>{session.state === 'feedback' && <Button type="button" variant="outline" onClick={() => setSession(current => retryTutorQuestion(current))}>{isFrench ? 'Réessayer' : 'Try again'}</Button>}</div>
        </form>}
      </TabsContent>
      {hasMathAnimation && <TabsContent value="animation" className="mt-3 space-y-3">
        <InteractiveMathAnimation expression={animationExpression!} />
        <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => setTab('teacher')}>{isFrench ? 'Retourner à Mon professeur' : 'Back to teacher'}</Button>
      </TabsContent>}
    </Tabs>
  </section>;
}

function LegacyInteractiveStudentSession({ grade, storageKey, practiceHref, lessonHref, videoHref }: {
  grade: string;
  storageKey?: string;
  practiceHref?: string;
  lessonHref?: string;
  videoHref?: string;
}) {
  const [initial] = useState(() => typeof window === 'undefined' ? null : restoreStudentSession(window.sessionStorage, storageKey));
  const [session, setSession] = useState(initial?.session ?? createInteractiveTutorSession);
  const [answer, setAnswer] = useState(initial?.answer ?? '');
  const [tab, setTab] = useState<StudentSessionTab>(initial?.tab ?? 'teacher');
  const answerEffectReady = useRef(false);
  useEffect(() => {
    if (window.location.hash === '#student-session') document.getElementById('student-session')?.scrollIntoView();
  }, []);
  useEffect(() => {
    if (!answerEffectReady.current) { answerEffectReady.current = true; return; }
    setAnswer('');
  }, [session.step, session.prerequisite]);
  useEffect(() => {
    if (typeof window !== 'undefined') saveStudentSession(window.sessionStorage, storageKey, session, answer, tab);
  }, [storageKey, session, answer, tab]);
  const demonstration = session.state === 'demonstrate';
  const submit = () => { setSession(current => submitTutorResponse(current, answer)); setAnswer(''); };
  return <section id="student-session" data-testid="interactive-student-session" className="min-w-0 rounded-xl border border-teal-200 bg-white p-3 dark:bg-slate-950">
    <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">À toi de jouer · {grade}</h3>
      <Button variant="ghost" size="sm" onClick={() => { setAnswer(''); setSession(createInteractiveTutorSession()); if (storageKey) window.sessionStorage.removeItem(storageKey); }}>Nouvel exercice</Button>
    </header>
    <Tabs value={tab} onValueChange={value => setTab(value as 'teacher' | 'animation')} className="w-full">
      <TabsList className="grid h-auto w-full grid-cols-2">
        <TabsTrigger value="teacher" className="min-h-11 whitespace-normal">Mon professeur</TabsTrigger>
        <TabsTrigger value="animation" className="min-h-11 whitespace-normal">Animation</TabsTrigger>
      </TabsList>
      <TabsContent value="teacher" data-testid="teacher-tab" className="mt-3">
        <p className="mb-3 font-semibold">{isTransferStage(session) && !demonstration ? 'Application : 326 − 157' : '325 − 148'}</p>
        <div className="mb-3" aria-label="Progression de l’exercice">
          <div className="mb-1 flex justify-between text-xs text-slate-600 dark:text-slate-300"><span>Étapes réussies</span><span data-testid="exercise-progress-count">{session.completedSteps.length} / 13</span></div>
          <div role="progressbar" aria-label="Progression de l’exercice" aria-valuemin={0} aria-valuemax={13} aria-valuenow={session.completedSteps.length} className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full rounded-full bg-teal-500 transition-[width]" style={{ width: `${Math.min(100, (session.completedSteps.length / 13) * 100)}%` }} /></div>
        </div>
        <SubtractionVisualGuide session={session} />
        {session.state === 'correction-explanation' && session.correction ? <div data-testid="pedagogical-correction" className="space-y-3">
          <h4 className="font-semibold">Pourquoi ?</h4><p>{session.correction.explanation}</p>
          <Button className="h-auto w-full whitespace-normal" onClick={() => setSession(demonstrateCorrectionMethod)}>Voir la méthode sur l’opération</Button>
        </div> : demonstration ? <div data-testid="twocards-learning-surface" className="space-y-3">
          <h4 className="font-semibold">Comment ?</h4>
          <p>On ajoute 10 unités en haut et 1 dizaine en bas : on ajoute la même quantité aux deux nombres, donc leur différence ne change pas.</p>
          <Button className="h-auto min-h-11 w-full whitespace-normal" onClick={() => setSession(continueAfterDemonstration)}>À moi d’essayer un autre calcul</Button>
        </div> : <>
          {session.feedback && !session.canAdvance && <p role="status" aria-live="polite" className="mb-3">{session.feedback}</p>}
          {session.state === 'complete' ? <div data-testid="completion-screen" className="space-y-3 rounded-lg bg-teal-50 p-3 dark:bg-teal-950/30"><h4 className="font-bold">Exercice terminé !</h4><p>326 − 157 = <strong>169</strong>. Bravo : tu as suivi les colonnes et gardé la différence en compensant les deux nombres.</p><dl className="grid grid-cols-2 gap-2 text-sm"><div><dt className="text-slate-600 dark:text-slate-300">Étapes réussies</dt><dd className="font-semibold">{session.completedSteps.length} / 13</dd></div><div><dt className="text-slate-600 dark:text-slate-300">Essais</dt><dd className="font-semibold">{session.attempts.length}</dd></div><div><dt className="text-slate-600 dark:text-slate-300">Indices demandés</dt><dd className="font-semibold">{Object.values(session.hintLevelsByStep).reduce((sum, count) => sum + count, 0)}</dd></div><div><dt className="text-slate-600 dark:text-slate-300">Points gagnés</dt><dd className="font-semibold">0 XP</dd></div></dl><p className="text-xs text-slate-600 dark:text-slate-300">Cette activité de pratique n’ajoute pas de XP : Tutorly attribue les XP selon les règles existantes des leçons et vidéos.</p><div className="grid gap-2 sm:grid-cols-2"><Button type="button" variant="outline" onClick={() => { setAnswer(''); setSession(createInteractiveTutorSession()); if (storageKey) window.sessionStorage.removeItem(storageKey); }}>Refaire le parcours</Button>{practiceHref ? <a className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground" href={practiceHref}>Faire un autre exercice</a> : <a className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground" href="/practice">Continuer à s’entraîner</a>}{lessonHref && <a className="inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-center text-sm font-medium" href={lessonHref}>Ouvrir la leçon associée</a>}{videoHref && <a className="inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-center text-sm font-medium" href={videoHref}>Regarder la vidéo associée</a>}</div></div> : session.state === 'needs-support' ? <><p>{session.question}</p><Button className="h-auto whitespace-normal" onClick={() => setSession(resumeWithSupport)}>Reprendre avec mon accompagnant</Button></> : session.canAdvance ? <div><p role="status">{session.feedback}</p><Button className="mt-3 min-h-11 w-full" onClick={() => setSession(advanceTutorStep)}>Suivant</Button></div> : <form onSubmit={event => { event.preventDefault(); submit(); }}>
            <h4 data-testid="active-question" className="font-semibold" aria-live="polite">{session.question}</h4>
            {session.step === 0 && <div className="mt-3 grid gap-2" role="group" aria-label="Réponses proposées">
              {['J’ajoute 10 unités en haut et 1 dizaine en bas', 'Je calcule 8 moins 5', 'Je commence par les dizaines'].map(choice => <Button key={choice} type="button" variant="outline" className="h-auto min-h-11 whitespace-normal text-left" onClick={() => setAnswer(choice)}>{choice}</Button>)}
            </div>}
            <label className="mt-3 block">{session.step === 0 ? 'Ton idée' : 'Ta réponse'}<input aria-label="Ta réponse" value={answer} onChange={event => setAnswer(event.target.value)} inputMode={session.step === 0 ? 'text' : 'numeric'} autoComplete="off" className="mt-1 h-11 w-full rounded-md border bg-background px-3" /></label>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button type="submit" disabled={!answer.trim()}>Valider ma réponse</Button>
              <Button type="button" variant="outline" onClick={() => setSession(requestTutorHint)}>Un indice</Button>
              {session.state === 'feedback' && <Button type="button" variant="outline" onClick={() => setSession(retryTutorQuestion)}>Réessayer</Button>}
              {session.hintLevel >= 2 && <Button type="button" variant="outline" onClick={() => setSession(demonstrateTutorStep)}>Revoir la méthode</Button>}
            </div>
          </form>}
        </>}
      </TabsContent>
      <TabsContent value="animation" data-testid="animation-tab" className="mt-3">
        <CompactMathStepper expression="325 - 148" className="text-sm" />
        <Button variant="outline" className="mt-3 min-h-11 w-full whitespace-normal" onClick={() => setTab('teacher')}>Retourner à Mon professeur</Button>
      </TabsContent>
    </Tabs>
  </section>;
}

export function InteractiveStudentSession(props: {
  grade?: string;
  storageKey?: string;
  practiceHref?: string;
  lessonHref?: string;
  videoHref?: string;
  practice?: GroupedRetryPractice;
  language?: 'fr' | 'en';
  onRetryOriginal?: () => void;
}) {
  if (props.practice) {
    return <DynamicPracticeSession
      practice={props.practice}
      language={props.language || 'fr'}
      onRetryOriginal={props.onRetryOriginal}
    />;
  }
  return <LegacyInteractiveStudentSession
    grade={props.grade || ''}
    storageKey={props.storageKey}
    practiceHref={props.practiceHref}
    lessonHref={props.lessonHref}
    videoHref={props.videoHref}
  />;
}
