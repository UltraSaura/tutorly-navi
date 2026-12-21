import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { teacherReviewRpc } from '@/lib/teacherReviewRpc';

import { editableDraftFields, type ReviewDraftContent } from '@/lib/teacherReviewDraftFields';

function describeField(path: string[], english: boolean) {
  const labels: Record<string, [string, string]> = {
    title: ['Titre', 'Title'], purpose: ['Objectif', 'Purpose'], difficulty: ['Difficulté', 'Difficulty'],
    lesson_goal: ['Objectif de la leçon', 'Lesson goal'], success_criteria: ['Critères de réussite', 'Success criteria'],
    prerequisites: ['Prérequis', 'Prerequisites'], sequence: ['Étapes', 'Steps'],
    description: ['Description', 'Description'], check_question: ['Question de vérification', 'Check question'],
    remediation_hint: ['Indice de remédiation', 'Remediation hint'], content: ['Contenu', 'Content'],
    question: ['Question', 'Question'], hints: ['Indices', 'Hints'], choices: ['Choix', 'Choices'],
    correct_answer: ['Bonne réponse', 'Correct answer'], explanation: ['Explication', 'Explanation'],
    success_feedback: ['Retour positif', 'Success feedback'], error_feedback: ['Retour en cas d’erreur', 'Error feedback'],
    context: ['Contexte', 'Context'], instruction: ['Consigne', 'Instruction'], reason: ['Raison', 'Reason'],
    conclusion: ['Conclusion', 'Conclusion'], steps: ['Étapes', 'Steps'], takeaway: ['À retenir', 'Takeaway'],
  };
  return path.slice(2).filter(part => part !== 'lesson').map(part =>
    /^\d+$/.test(part) ? String(Number(part) + 1) : labels[part]?.[english ? 1 : 0] ?? part.replace(/_/g, ' ')
  ).join(' › ');
}

export function TeacherDraftEditor({ draftId, token, content, levelIndex, english, onCancel, onSaved }: {
  draftId: string; token: string; content: ReviewDraftContent; levelIndex: number;
  english: boolean; onCancel: () => void; onSaved: (content: ReviewDraftContent) => void;
}) {
  const fields = useMemo(() => editableDraftFields(content.levels?.[levelIndex], levelIndex), [content, levelIndex]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const changes = fields.filter(f => values[f.path.join('.')] !== undefined && values[f.path.join('.')] !== f.value)
    .map(f => ({ path: f.path, value: values[f.path.join('.')] }));
  const dirty = changes.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const cancel = () => {
    if (!dirty || window.confirm(english ? 'Discard unsaved changes?' : 'Abandonner les modifications non enregistrées ?')) onCancel();
  };
  const save = async () => {
    if (!dirty || busy) return;
    if (changes.some(c => !c.value.trim() || c.value.length > 20000) || changes.length > 300) {
      setError(english ? 'Fields must contain 1–20,000 characters. Save up to 300 changes at a time.' : 'Chaque champ doit contenir 1 à 20 000 caractères. Enregistrez au maximum 300 modifications à la fois.');
      return;
    }
    setBusy(true); setError('');
    try {
      const { data, error: failure } = await teacherReviewRpc<ReviewDraftContent>('save_teacher_review_draft', {
        p_token: token || null, p_draft_id: draftId, p_expected: content, p_changes: changes,
      });
      if (failure) {
        setError(failure.code === '40001'
          ? (english ? 'This draft changed. Copy your edits, then reload the page.' : 'Ce brouillon a changé. Copiez vos modifications, puis rechargez la page.')
          : (english ? 'Unable to save. Check your access and try again.' : 'Enregistrement impossible. Vérifiez votre accès et réessayez.'));
      } else if (!data || !Array.isArray(data.levels)) {
        setError(english ? 'Unexpected save response. Reload to check the draft.' : 'Réponse inattendue. Rechargez la page pour vérifier le brouillon.');
      } else onSaved(data);
    } catch {
      setError(english ? 'Unable to save. Please try again.' : 'Enregistrement impossible. Réessayez.');
    } finally { setBusy(false); }
  };
  return <section className="space-y-4 rounded-lg border p-4" aria-label={english ? 'Edit lesson' : 'Modifier la leçon'}>
    <h3 className="text-lg font-semibold">{english ? 'Edit this level' : 'Modifier ce niveau'}</h3>
    <p className="text-sm text-muted-foreground">{english ? 'Edit text fields below. Changes remain unpublished. Interactive activities and visuals are preserved.' : 'Modifiez les champs de texte. Les changements restent en brouillon. Les activités interactives et les visuels sont conservés.'}</p>
    {fields.length === 0 && <p>{english ? 'No editable text fields in this level.' : 'Aucun champ de texte modifiable dans ce niveau.'}</p>}
    {fields.map(field => {
      const key = field.path.join('.');
      return <label key={key} className="block space-y-1">
        <span className="block break-all text-xs text-muted-foreground">{describeField(field.path, english)}</span>
        <textarea className="min-h-20 w-full rounded-md border bg-background p-2 text-sm" disabled={busy}
          value={values[key] ?? field.value} onChange={event => setValues(old => ({ ...old, [key]: event.target.value }))} />
      </label>;
    })}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="sticky bottom-2 flex gap-2 rounded-md border bg-background p-3">
      <Button onClick={() => void save()} disabled={!dirty || busy}>{busy ? (english ? 'Saving…' : 'Enregistrement…') : (english ? 'Save draft' : 'Enregistrer le brouillon')}</Button>
      <Button variant="outline" onClick={cancel} disabled={busy}>{english ? 'Cancel' : 'Annuler'}</Button>
    </div>
  </section>;
}
