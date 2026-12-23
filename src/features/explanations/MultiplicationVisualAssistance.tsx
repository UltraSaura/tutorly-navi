import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { MultiplicationDigitStep } from '@/utils/unifiedMultiplicationEngine';
import type { MultiplicationCheckpoint, MultiplicationCheckpointTarget } from './multiplicationCheckpointEngine';

export type MultiplicationAssistanceChoice = 'groups' | 'table' | 'carry' | 'written-digit' | 'outgoing-carry' | 'place-value';

const places = ['unités', 'dizaines', 'centaines', 'milliers', 'dizaines de milliers'];
const placeName = (column: number) => places[column] ?? `rang ${column + 1}`;

function choiceForTarget(target: MultiplicationCheckpointTarget): MultiplicationAssistanceChoice | null {
  if (target === 'multiplication-fact') return 'groups';
  if (target === 'incoming-carry') return 'carry';
  if (target === 'written-digit') return 'written-digit';
  if (target === 'outgoing-carry') return 'outgoing-carry';
  if (target === 'place-value') return 'place-value';
  // A learner who hesitates on how to write a two-digit total sees the exchange directly.
  if (target === 'decision-write-result') return 'outgoing-carry';
  return null;
}

export function MultiplicationVisualAssistance({
  step,
  checkpoint,
  suggestedKind,
  useTables = false,
  onInteraction,
  onResolved,
  onClose,
}: {
  step: MultiplicationDigitStep;
  checkpoint: MultiplicationCheckpoint;
  suggestedKind?: MultiplicationAssistanceChoice;
  useTables?: boolean;
  onInteraction: (kind: MultiplicationAssistanceChoice) => void;
  onResolved: (input: { target: MultiplicationCheckpointTarget; completesPrimary: boolean }) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<MultiplicationAssistanceChoice | null>(suggestedKind ?? (useTables && checkpoint.target === 'multiplication-fact' ? 'table' : choiceForTarget(checkpoint.target)));
  const [shownGroups, setShownGroups] = useState(0);
  const [stage, setStage] = useState<'groups' | 'table' | 'carry-choice' | 'carry-total' | 'reveal-total' | 'written-choice' | 'carry-output' | 'place-choice' | 'exchange'>(() => checkpoint.target === 'decision-write-result' ? 'exchange' : suggestedKind === 'carry' ? 'carry-choice' : useTables ? 'table' : 'groups');
  const [answer, setAnswer] = useState('');
  const [exchangedGroups, setExchangedGroups] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const notifiedInitialAssistance = useRef(false);

  useEffect(() => {
    if (suggestedKind && !notifiedInitialAssistance.current) {
      notifiedInitialAssistance.current = true;
      onInteraction(suggestedKind);
    }
  }, [suggestedKind, onInteraction]);

  const start = (selected: MultiplicationAssistanceChoice) => {
    setKind(selected);
    setAnswer('');
    setFeedback(null);
    setExchangedGroups(0);
    onInteraction(selected);
    if (selected === 'table') setStage('table');
    if (selected === 'groups') { setShownGroups(0); setStage('groups'); }
    if (selected === 'carry') setStage('carry-choice');
    if (selected === 'written-digit') setStage('reveal-total');
    if (selected === 'outgoing-carry') setStage('carry-output');
    if (selected === 'place-value') setStage('place-choice');
  };

  const checkNumeric = (expected: number, target: MultiplicationCheckpointTarget, completesPrimary: boolean) => {
    if (answer.trim() !== String(expected)) {
      setFeedback(kind === 'groups' && stage === 'groups'
        ? `Chaque groupe contient ${step.multiplicandDigit} objets. Compte le premier groupe, puis ajoute la même quantité pour chacun des groupes suivants. Si tu hésites, pointe les objets un par un.`
        : 'Recompte les éléments visibles, puis vérifie la colonne concernée.');
      return;
    }
    setFeedback(null);
    // The learner is only asked for the product here; the carry stays their own decision.
    if (checkpoint.target === 'multiplication-fact' && ((kind === 'groups' && stage === 'groups') || (kind === 'table' && stage === 'table'))) {
      onResolved({ target: 'multiplication-fact', completesPrimary: true });
      return;
    }
    if (((kind === 'groups' && stage === 'groups') || (kind === 'table' && stage === 'table')) && step.incomingCarry > 0) {
      setStage('carry-total');
      setAnswer('');
      return;
    }
    if (kind === 'carry' && stage === 'carry-choice') {
      setStage('carry-total');
      setAnswer('');
      return;
    }
    if (step.outgoingCarry > 0 && (kind === 'groups' || kind === 'table' || kind === 'carry')) {
      setStage('exchange');
      return;
    }
    onResolved({ target, completesPrimary });
  };

  const chooseDigit = (value: number, expected: number, target: MultiplicationCheckpointTarget, completesPrimary: boolean) => {
    if (value !== expected) {
      setFeedback('Ce choix ne correspond pas à la valeur de cette colonne. Observe les blocs et réessaie.');
      return;
    }
    if (kind === 'carry' && stage === 'carry-choice') {
      setFeedback(null);
      setStage('carry-total');
      setAnswer('');
      return;
    }
    if (target === 'outgoing-carry' && step.outgoingCarry > 0) {
      setStage('exchange');
      return;
    }
    onResolved({ target, completesPrimary });
  };

  const showMenu = () => <div className="flex flex-wrap gap-2" data-testid="multiplication-assistance-options">
    {useTables
      ? <Button type="button" size="sm" variant="outline" onClick={() => start('table')}>Utiliser les tables</Button>
      : <Button type="button" size="sm" variant="outline" onClick={() => start('groups')}>Voir les groupes égaux</Button>}
    {step.incomingCarry > 0 && <Button type="button" size="sm" variant="outline" onClick={() => start('carry')}>Suivre la retenue reçue</Button>}
    <Button type="button" size="sm" variant="outline" onClick={() => start('written-digit')}>Choisir le chiffre à écrire</Button>
    {step.outgoingCarry > 0 && <Button type="button" size="sm" variant="outline" onClick={() => start('outgoing-carry')}>Choisir la retenue à reporter</Button>}
    <Button type="button" size="sm" variant="outline" onClick={() => start('place-value')}>Repérer la colonne du résultat</Button>
  </div>;

  return <section className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-800 dark:bg-sky-950/30" data-testid="multiplication-visual-assistance" data-assistance-kind={kind ?? 'choose'} aria-label="Aide visuelle pour la multiplication">
    <div className="mb-2 flex items-center justify-between gap-2">
      <h4 className="font-semibold">Aide visuelle pour cette colonne</h4>
      <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
    </div>
    {!kind && showMenu()}

    {kind === 'table' && stage === 'table' && <form className="space-y-3" data-testid="multiplication-table-remediation" onSubmit={event => {
      event.preventDefault();
      checkNumeric(step.multiplicandDigit * step.multiplierDigit, 'multiplication-fact', step.incomingCarry === 0);
    }}>
      <p className="text-sm">Retrouve <strong>{step.multiplicandDigit} × {step.multiplierDigit}</strong> dans les tables de multiplication. Tu peux utiliser ta table de référence.</p>
      <label className="grid gap-1 text-sm">Produit des deux chiffres
        <input aria-label="Produit des deux chiffres" inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 rounded-md border bg-background px-3" />
      </label>
      <Button type="submit" disabled={!answer.trim()}>Vérifier</Button>
    </form>}

    {kind === 'groups' && <div className="space-y-3" data-testid="equal-groups-remediation">
      <p className="text-sm">Multiplier, c’est réunir des groupes de même taille. Construis {step.multiplierDigit} groupes de {step.multiplicandDigit} objets, puis compte-les.</p>
      <p className="text-xs text-muted-foreground" data-testid="equal-groups-progress" aria-live="polite">{shownGroups} / {step.multiplierDigit} groupes construits</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label={`${shownGroups} groupes visibles sur ${step.multiplierDigit}`}>
        {Array.from({ length: shownGroups }, (_, group) => <div key={group} className="flex min-h-14 flex-wrap items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-white p-2" aria-label={`Groupe ${group + 1}`}>
          {Array.from({ length: step.multiplicandDigit }, (_, item) => <span key={item} className="h-3.5 w-3.5 rounded-full border border-emerald-500 bg-emerald-300" aria-hidden="true" />)}
        </div>)}
      </div>
      {shownGroups < step.multiplierDigit && <Button type="button" size="sm" onClick={() => setShownGroups(count => Math.min(step.multiplierDigit, count + 1))}>Ajouter le groupe {shownGroups + 1}</Button>}
      {shownGroups === step.multiplierDigit && stage === 'groups' && <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); checkNumeric(step.multiplicandDigit * step.multiplierDigit, 'multiplication-fact', step.incomingCarry === 0); }}>
        <label className="grid min-w-0 flex-1 gap-1 text-sm">Combien d’objets y a-t-il dans tous les groupes ?<input aria-label="Nombre total dans les groupes" inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 rounded-md border bg-white px-3 text-slate-900" /></label>
        <Button type="submit" disabled={!answer.trim()}>Vérifier</Button>
      </form>}
      {shownGroups === step.multiplierDigit && stage === 'carry-total' && <form className="space-y-3" onSubmit={event => { event.preventDefault(); checkNumeric(step.intermediate, 'intermediate', true); }}>
        {step.incomingCarry > 0 && <p className="rounded-lg bg-white p-3 text-center font-mono font-bold">{step.multiplicandDigit * step.multiplierDigit} + {step.incomingCarry} = ?</p>}
        <label className="grid gap-1 text-sm">Quel total obtient-on avec la retenue ?<input aria-label="Total après les groupes et la retenue" inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 rounded-md border bg-white px-3 text-slate-900" /></label>
        <Button type="submit" disabled={!answer.trim()}>Vérifier</Button>
      </form>}
    </div>}

    {kind === 'carry' && stage === 'carry-choice' && <div className="space-y-3" data-testid="incoming-carry-remediation">
      <p className="text-sm">Le produit des chiffres est <strong>{step.multiplicandDigit * step.multiplierDigit} {placeName(step.resultPosition)}</strong>. La petite retenue vient de la colonne à droite.</p>
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-white p-3" aria-label="Produit et retenue reçue">
        <span className="rounded border border-sky-300 bg-sky-100 px-3 py-2 font-mono font-bold">{step.multiplicandDigit * step.multiplierDigit} {placeName(step.resultPosition)}</span>
        <span aria-hidden="true">+</span>
        <span className="rounded border border-amber-400 bg-amber-100 px-3 py-2 font-mono font-bold" aria-label={`Retenue reçue, rang des ${placeName(step.resultPosition)}`}>{step.incomingCarry} {placeName(step.resultPosition)}</span>
      </div>
      <p className="text-sm font-medium">Combien d’unités du rang des {placeName(step.resultPosition)} sont reportées depuis la colonne précédente ?</p>
      <div className="flex flex-wrap gap-2">{Array.from({ length: 10 }, (_, value) => <Button key={value} type="button" size="sm" variant="outline" aria-label={`Retenue ${value}`} onClick={() => chooseDigit(value, step.incomingCarry, 'incoming-carry', false)}>{value}</Button>)}</div>
    </div>}

    {kind === 'carry' && stage === 'carry-total' && <form className="space-y-3" data-testid="carry-total-remediation" onSubmit={event => { event.preventDefault(); checkNumeric(step.intermediate, 'intermediate', true); }}>
      <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg bg-white p-3 font-mono text-lg font-bold" aria-label="Produit plus retenue">
        <span className="rounded border border-sky-300 bg-sky-100 px-3 py-2">{step.multiplicandDigit * step.multiplierDigit}</span><span>+</span><span className="rounded border border-amber-400 bg-amber-100 px-3 py-2">{step.incomingCarry}</span><span>= ?</span>
      </div>
      <label className="grid gap-1 text-sm">Quel total obtient-on dans cette colonne ?<input aria-label="Total avec la retenue" inputMode="numeric" value={answer} onChange={event => setAnswer(event.target.value)} className="h-11 rounded-md border bg-white px-3 text-slate-900" /></label>
      <Button type="submit" disabled={!answer.trim()}>Vérifier le total</Button>
    </form>}

    {kind === 'written-digit' && stage === 'reveal-total' && <div className="space-y-3" data-testid="written-digit-remediation">
      <p className="text-sm">La démonstration montre le calcul complet : <strong>{step.intermediate}</strong>. Le chiffre des unités reste dans la colonne des {placeName(step.resultPosition)}.</p>
      <div className="flex flex-wrap gap-2" aria-label="Choisir le chiffre écrit">{Array.from({ length: 10 }, (_, value) => <Button key={value} type="button" size="sm" variant="outline" aria-label={`Écrire ${value}`} onClick={() => chooseDigit(value, step.writtenDigit, 'written-digit', false)}>{value}</Button>)}</div>
    </div>}

    {kind === 'outgoing-carry' && stage === 'carry-output' && <div className="space-y-3" data-testid="outgoing-carry-remediation">
      <p className="text-sm">Le total de la colonne est <strong>{step.intermediate}</strong>. Le chiffre des unités reste écrit ici; choisis les dizaines complètes qui passent au rang des {placeName(step.resultPosition + 1)}.</p>
      <div className="flex flex-wrap gap-2" aria-label="Choisir la retenue à reporter">{Array.from({ length: 10 }, (_, value) => <Button key={value} type="button" size="sm" variant="outline" aria-label={`Reporter ${value}`} onClick={() => chooseDigit(value, step.outgoingCarry, 'outgoing-carry', false)}>{value}</Button>)}</div>
    </div>}

    {kind && stage === 'exchange' && <div className="space-y-3" data-testid="place-value-exchange">
      {checkpoint.kind === 'decision' && <p className="text-sm font-semibold" data-testid="exchange-total">Tu as {step.intermediate} {placeName(step.resultPosition)} à écrire.</p>}
      <p className="text-sm">Dans la colonne des {placeName(step.resultPosition)}, chaque groupe de 10 unités devient 1 unité du rang des {placeName(step.resultPosition + 1)}. Fais chaque échange pour voir la retenue se former.</p>
      <div className="flex flex-wrap gap-2" aria-label={`Échanges effectués : ${exchangedGroups} sur ${step.outgoingCarry}`}>
        {Array.from({ length: exchangedGroups }, (_, index) => <span key={index} className="grid h-12 w-12 place-items-center rounded-lg border-2 border-violet-400 bg-violet-100 font-mono font-bold text-violet-900" aria-label={`1 unité du rang des ${placeName(step.resultPosition + 1)}`}>1 {placeName(step.resultPosition + 1).slice(0, 1)}</span>)}
      </div>
      {exchangedGroups < step.outgoingCarry
        ? <>
            <div className="grid w-fit grid-cols-5 gap-1 rounded-lg border border-sky-300 bg-white p-2" data-testid="ten-place-units" aria-label={`10 unités du rang des ${placeName(step.resultPosition)}`}>
              {Array.from({ length: 10 }, (_, index) => <span key={index} className="grid h-8 w-8 place-items-center rounded border border-sky-400 bg-sky-100 text-xs font-bold text-sky-900" aria-hidden="true">1</span>)}
            </div>
            <Button type="button" size="sm" className="h-auto min-h-10 max-w-full whitespace-normal text-left" onClick={() => setExchangedGroups(count => count + 1)}>Échanger 10 unités des {placeName(step.resultPosition)} en 1 unité des {placeName(step.resultPosition + 1)}</Button>
          </>
        : <Button type="button" size="sm" onClick={() => onResolved({ target: kind === 'outgoing-carry' ? 'outgoing-carry' : checkpoint.target, completesPrimary: kind !== 'outgoing-carry' })}>Continuer avec la retenue</Button>}
      <p className="text-xs text-muted-foreground">{exchangedGroups} retenue(s) formée(s) sur {step.outgoingCarry}.</p>
    </div>}

    {kind === 'place-value' && stage === 'place-choice' && <div className="space-y-3" data-testid="place-value-remediation">
      <p className="text-sm">Le chiffre actif est écrit dans la colonne alignée avec sa valeur de position.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{places.slice(0, Math.max(3, step.resultPosition + 1)).map((place, index) => <Button key={place} type="button" size="sm" variant="outline" aria-label={`Colonne ${place}`} onClick={() => { if (index !== step.resultPosition) { setFeedback('Cette colonne ne correspond pas au rang du chiffre actif.'); return; } onResolved({ target: 'place-value', completesPrimary: false }); }}>{place}</Button>)}</div>
    </div>}

    {feedback && <p role="status" className="mt-3 text-sm font-medium text-rose-700">{feedback}</p>}
  </section>;
}
