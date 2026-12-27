import { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { LessonV2Player } from '@/components/learning/LessonV2Player';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PageMeta } from '@/components/seo/PageMeta';
import type { LessonV2 } from '@/types/lesson-generator';
import { useTranslation } from 'react-i18next';
import { useSubjectLabel } from '@/i18n/useSubjectLabel';
import { getSchoolLevelLabel, normalizeSchoolLevel } from '@/domain/schoolLevels';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { Link } from 'react-router-dom';
import { VISUAL_KINDS } from '@/components/learning/PedagogicalVisual';
import { starterVisualData } from '@/pages/admin/StagingLessonWorkflowPage';
import { classifyStagingTopic, getStoredStagingTopicKind, updateDraftVersion, type LessonVersion } from '@/services/lessonVersionWorkflow';

type Draft = {
  id: string;
  topic_id: string;
  topic_name: string;
  subject_name: string;
  curriculum_level_code: string | null;
  status?: 'draft' | 'validated';
  created_at: string;
  updated_at?: string;
  language?: 'fr' | 'en';
  lesson_content: { levels?: Array<{ id?: string; level_number?: number; title?: string; lesson: LessonV2 }> };
};

const dateLabel = (value: string, language = 'fr') => new Intl.DateTimeFormat(language.startsWith('fr') ? 'fr-FR' : 'en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Paris',
}).format(new Date(value));

export function getTeacherReviewShareKey(hash: string): string {
  return new URLSearchParams(hash.replace(/^#/, '')).get('key') ?? '';
}

async function loadAdminDrafts(): Promise<{ data: Draft[] | null; error: unknown }> {
  const versionsResult = await (supabase as any)
    .from('topic_lesson_versions')
    .select('id, topic_id, lesson_content, created_at, updated_at, status, language')
    .in('status', ['draft', 'validated'])
    .order('created_at', { ascending: false });
  if (versionsResult.error) return { data: null, error: versionsResult.error };
  const versions = (versionsResult.data ?? []) as Array<{ id: string; topic_id: string; lesson_content: Draft['lesson_content']; created_at: string; updated_at: string; status: 'draft' | 'validated'; language?: 'fr' | 'en' }>;
  const topicIds = [...new Set(versions.map((row) => row.topic_id))];
  if (!topicIds.length) return { data: [], error: null };
  const topicsResult = await (supabase as any)
    .from('topics')
    .select('id, name, curriculum_level_code, curriculum_subject_id')
    .in('id', topicIds);
  if (topicsResult.error) return { data: null, error: topicsResult.error };
  const topics = (topicsResult.data ?? []) as Array<{ id: string; name: string; curriculum_level_code: string | null; curriculum_subject_id: string | null }>;
  const subjectIds = [...new Set(topics.map((topic) => topic.curriculum_subject_id).filter(Boolean))];
  const subjectsResult = subjectIds.length
    ? await (supabase as any).from('subjects').select('id, name').in('id', subjectIds)
    : { data: [], error: null };
  if (subjectsResult.error) return { data: null, error: subjectsResult.error };
  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  const subjectById = new Map<string, string>((subjectsResult.data ?? []).map((subject: { id: string; name: string }) => [subject.id, subject.name]));
  return {
    data: versions.flatMap((version) => {
      const topic = topicById.get(version.topic_id);
      if (!topic) return [];
      return [{ id: version.id, topic_id: version.topic_id, topic_name: topic.name, subject_name: topic.curriculum_subject_id ? subjectById.get(topic.curriculum_subject_id) ?? 'Matière non renseignée' : 'Matière non renseignée', curriculum_level_code: topic.curriculum_level_code, created_at: version.created_at, updated_at: version.updated_at, language: version.language, status: version.status, lesson_content: version.lesson_content }];
    }),
    error: null,
  };
}

export default function TeacherDraftReviewPage() {
  const { i18n } = useTranslation();
  const { hasPermission, isLoading: adminLoading } = useAdminAuth();
  const canReviewAsAdmin = hasPermission('content.read');
  const canEditLessons = hasPermission('content.write');
  const canPublishLessons = hasPermission('content.publish');
  const subjectLabel = useSubjectLabel();
  const isEnglish = (i18n.resolvedLanguage || i18n.language || 'fr').startsWith('en');
  const copy = isEnglish ? {
    badge: 'TEACHER REVIEW · LESSON DRAFTS', title: 'Lesson drafts for review',
    intro: 'Choose a lesson on the left, then browse its levels as a student. This page is read-only; these drafts are not published in Tutorly. Page labels follow your app language; lesson content stays in the language it was written in.',
    allDrafts: 'Lesson drafts', refresh: 'Drafts are loaded from staging whenever this page opens.', search: 'Search lessons…', searchLabel: 'Search lessons', allSubjects: 'All subjects', allLevels: 'All levels', shown: 'shown', version: 'version', versions: 'versions', noMatch: 'No lessons match these filters.', noLevel: 'Level not specified', created: 'created', draft: 'DRAFT · UNPUBLISHED', lesson: 'Lesson', noDrafts: 'No authorized drafts are currently available.', invalid: 'This review link is invalid, expired, revoked, or outside the authorized draft scope.', databaseError: 'The staging review service could not be reached. Please try again later.', missingKey: 'This private review link is missing its access key. Sign in with an administrator account to open drafts.', signIn: 'Sign in to view drafts', editSignIn: 'Sign in with an administrator account to edit and save lessons.', loading: 'Loading drafts…', level: 'Level', versionTag: 'Version', levels: 'Lesson levels', draftsList: 'Lesson drafts', adminMode: 'Administrator read-only review', shareTitle: 'Share with a teacher', createLink: 'Create private link', copyLink: 'Copy link', copied: 'Link copied', revoke: 'Revoke', activeLinks: 'Active private links', noActiveLinks: 'No active private links',
  } : {
    badge: 'RELECTURE ENSEIGNANT · BROUILLONS DE LEÇONS', title: 'Brouillons de leçons à relire',
    intro: 'Choisissez une leçon à gauche, puis parcourez ses niveaux comme un élève. Cette page est en lecture seule : ces brouillons ne sont pas publiés dans Tutorly. Les libellés suivent la langue de l’application ; le contenu d’une leçon reste dans sa langue de rédaction.',
    allDrafts: 'Brouillons de leçons', refresh: 'Les brouillons sont chargés depuis le staging à chaque ouverture.', search: 'Rechercher une leçon…', searchLabel: 'Rechercher une leçon', allSubjects: 'Toutes les matières', allLevels: 'Tous les niveaux', shown: 'affichée', version: 'version', versions: 'versions', noMatch: 'Aucune leçon ne correspond à ces filtres.', noLevel: 'Niveau non renseigné', created: 'créée le', draft: 'BROUILLON · NON PUBLIÉ', lesson: 'Leçon', noDrafts: 'Aucun brouillon autorisé n’est actuellement disponible.', invalid: 'Ce lien de relecture est invalide, expiré, révoqué ou hors du périmètre autorisé.', databaseError: 'Le service de relecture staging est indisponible. Réessayez plus tard.', missingKey: 'Ce lien privé ne contient pas sa clé d’accès. Connectez-vous avec un compte administrateur pour ouvrir les brouillons.', signIn: 'Se connecter pour afficher les brouillons', editSignIn: 'Connectez-vous avec un compte administrateur pour modifier et enregistrer les leçons.', loading: 'Chargement des brouillons…', level: 'Niveau', versionTag: 'Version', levels: 'Niveaux de la leçon', draftsList: 'Brouillons de leçons', adminMode: 'Relecture administrateur en lecture seule', shareTitle: 'Partager avec un enseignant', createLink: 'Créer un lien privé', copyLink: 'Copier le lien', copied: 'Lien copié', revoke: 'Révoquer', activeLinks: 'Liens privés actifs', noActiveLinks: 'Aucun lien privé actif',
  };
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing_key' | 'invalid_token' | 'empty' | 'database_error'>('loading');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [selectedId, setSelectedId] = useState('');
  const [levelIndex, setLevelIndex] = useState(0);
  const [editingId, setEditingId] = useState('');
  const [editContent, setEditContent] = useState<Draft['lesson_content'] | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');
  const [editMessage, setEditMessage] = useState('');
  const [visualTarget, setVisualTarget] = useState('new');
  const [visualKind, setVisualKind] = useState<(typeof VISUAL_KINDS)[number]>('reference_grid');
  const [visualTitle, setVisualTitle] = useState('Grille de repérage');
  const [visualContent, setVisualContent] = useState('Observe les repères et utilise-les pour comprendre la notion.');
  const [visualBackground, setVisualBackground] = useState<'blank' | 'math_grid'>('math_grid');
  const [visualDataJson, setVisualDataJson] = useState(JSON.stringify(starterVisualData('reference_grid'), null, 2));
  const [visualInsertAfter, setVisualInsertAfter] = useState('end');
  const [shareLinks, setShareLinks] = useState<Array<{ shareId: string; createdAt: string; expiresAt: string; revokedAt: string | null }>>([]);
  const [shareUrl, setShareUrl] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareError, setShareError] = useState('');
  const shareToken = typeof window === 'undefined' ? '' : getTeacherReviewShareKey(window.location.hash);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (adminLoading) return;
      if (!shareToken && !canReviewAsAdmin) { setLoadState('missing_key'); setLoading(false); return; }
      const result = canReviewAsAdmin
        ? await loadAdminDrafts()
        : await (supabase as any).rpc('get_teacher_review_drafts', { p_token: shareToken });
      if (!active) return;
      if (result?.error) setLoadState('database_error');
      else if (!Array.isArray(result?.data)) setLoadState('database_error');
      else { const rows = result.data as Draft[]; setDrafts(rows); setSelectedId(rows[0]?.id ?? ''); setLoadState(rows.length === 0 ? (shareToken ? 'invalid_token' : 'empty') : 'ready'); }
      setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [adminLoading, canReviewAsAdmin, shareToken]);

  useEffect(() => {
    if (adminLoading || shareToken || !canReviewAsAdmin) return;
    const loadLinks = async () => {
      const { data, error } = await supabase.functions.invoke('teacher-review-share', { body: { action: 'list' } });
      if (error || !Array.isArray(data?.links)) setShareError('Unable to load private review links.');
      else setShareLinks(data.links);
    };
    void loadLinks();
  }, [adminLoading, canReviewAsAdmin, shareToken]);

  const createShareLink = async () => {
    setShareBusy(true); setShareError(''); setShareCopied(false);
    const { data, error } = await supabase.functions.invoke('teacher-review-share', { body: { action: 'create', expiresInDays: 30 } });
    if (error || typeof data?.token !== 'string') setShareError('Unable to create a private review link.');
    else {
      setShareUrl(`${window.location.origin}/teacher-review/drafts#key=${encodeURIComponent(data.token)}`);
      setShareLinks((currentLinks) => [{ shareId: data.shareId, createdAt: data.createdAt, expiresAt: data.expiresAt, revokedAt: null }, ...currentLinks]);
    }
    setShareBusy(false);
  };

  const copyShareLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setShareCopied(true);
  };

  const revokeShareLink = async (shareId: string) => {
    setShareBusy(true); setShareError('');
    const { error } = await supabase.functions.invoke('teacher-review-share', { body: { action: 'revoke', shareId } });
    if (error) setShareError('Unable to revoke this private review link.');
    else setShareLinks((links) => links.map((link) => link.shareId === shareId ? { ...link, revokedAt: new Date().toISOString() } : link));
    setShareBusy(false);
  };

  const filteredDrafts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr-FR');
    return drafts.filter((draft) => {
      const matchesQuery = !query || `${draft.topic_name} ${draft.subject_name} ${draft.curriculum_level_code ?? ''} ${draft.id}`.toLocaleLowerCase('fr-FR').includes(query);
      return matchesQuery && (subjectFilter === 'all' || draft.subject_name === subjectFilter) && (levelFilter === 'all' || normalizeSchoolLevel(draft.curriculum_level_code) === levelFilter);
    });
  }, [drafts, search, subjectFilter, levelFilter]);
  const subjects = useMemo(() => [...new Set(drafts.map((draft) => draft.subject_name).filter(Boolean))].sort((a, b) => subjectLabel(a).localeCompare(subjectLabel(b), i18n.resolvedLanguage || 'fr')), [drafts, i18n.resolvedLanguage, subjectLabel]);
  const levelsOptions = useMemo(() => [...new Set(drafts.map((draft) => normalizeSchoolLevel(draft.curriculum_level_code)).filter((level): level is string => Boolean(level)))].sort((a, b) => getSchoolLevelLabel(a, i18n.resolvedLanguage || 'fr').localeCompare(getSchoolLevelLabel(b, i18n.resolvedLanguage || 'fr'), i18n.resolvedLanguage || 'fr')), [drafts, i18n.resolvedLanguage]);
  const selected = filteredDrafts.find((draft) => draft.id === selectedId) ?? filteredDrafts[0];
  const activeContent = selected && editingId === selected.id && editContent ? editContent : selected?.lesson_content;
  const levels = activeContent?.levels ?? [];
  const current = levels[Math.min(levelIndex, Math.max(0, levels.length - 1))];

  const beginEditing = () => {
    if (!selected) return;
    setEditingId(selected.id);
    setEditContent(structuredClone(selected.lesson_content));
    setEditError(''); setEditMessage('');
  };
  const updateLesson = (mutator: (lesson: Record<string, unknown>) => void) => {
    if (!activeContent) return;
    const next = structuredClone(activeContent);
    const lesson = next.levels?.[levelIndex]?.lesson as unknown as Record<string, unknown> | undefined;
    if (!lesson) return;
    mutator(lesson);
    setEditContent(next); setEditError(''); setEditMessage('');
  };
  const updateBlock = (blockIndex: number, mutator: (block: Record<string, unknown>) => void) => updateLesson((lesson) => {
    const sequence = lesson.sequence;
    if (!Array.isArray(sequence)) return;
    const block = sequence[blockIndex];
    if (block && typeof block === 'object') mutator(block as Record<string, unknown>);
  });
  const selectVisualTarget = (value: string) => {
    setVisualTarget(value); setEditError(''); setEditMessage('');
    if (value === 'new') {
      setVisualKind('reference_grid'); setVisualTitle('Grille de repérage');
      setVisualContent('Observe les repères et utilise-les pour comprendre la notion.');
      setVisualBackground('math_grid');
      setVisualDataJson(JSON.stringify(starterVisualData('reference_grid'), null, 2));
      return;
    }
    const block = current?.lesson.sequence[Number(value)] as unknown as Record<string, unknown> | undefined;
    const visual = block?.visual && typeof block.visual === 'object' ? block.visual as Record<string, unknown> : null;
    if (!block || !visual) return;
    const kind = String(visual.kind ?? 'reference_grid');
    setVisualKind((VISUAL_KINDS as readonly string[]).includes(kind) ? kind as (typeof VISUAL_KINDS)[number] : 'reference_grid');
    setVisualTitle(String(block.title ?? kind.replaceAll('_', ' ')));
    setVisualContent(String(block.content ?? ''));
    const visualData = visual.data && typeof visual.data === 'object' && !Array.isArray(visual.data) ? visual.data as Record<string, unknown> : starterVisualData(kind);
    setVisualBackground(visualData.canvas_background === 'math_grid' ? 'math_grid' : 'blank');
    setVisualDataJson(JSON.stringify(visualData, null, 2));
  };
  const applyVisual = (insert: boolean) => {
    let data: unknown;
    try { data = JSON.parse(visualDataJson); } catch { setEditError(isEnglish ? 'The visual data must be valid JSON.' : 'Les données du visuel doivent être un JSON valide.'); return; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) { setEditError(isEnglish ? 'The visual data must be a JSON object.' : 'Les données du visuel doivent être un objet JSON.'); return; }
    if (insert) {
      updateLesson((lesson) => {
        const sequence = lesson.sequence as unknown as Array<Record<string, unknown>>;
        const block = { id: `teacher-visual-${crypto.randomUUID()}`, type: 'visual', title: visualTitle || visualKind.replaceAll('_', ' '), content: visualContent, visual: { kind: visualKind, purpose: visualContent || 'Représentation ajoutée par l’enseignant.', alt_text: visualTitle || `Visuel pédagogique : ${visualKind.replaceAll('_', ' ')}`, data: { ...(data as Record<string, unknown>), canvas_background: visualBackground } } };
        const afterIndex = visualInsertAfter === 'end' ? sequence.length - 1 : Number(visualInsertAfter);
        sequence.splice(Math.max(0, Math.min(sequence.length, afterIndex + 1)), 0, block);
      });
      setVisualTarget('new'); setEditMessage(isEnglish ? 'Visual added to this lesson level.' : 'Le visuel a été ajouté à ce niveau.');
      return;
    }
    const blockIndex = Number(visualTarget);
    updateBlock(blockIndex, (block) => {
      const oldVisual = block.visual && typeof block.visual === 'object' ? block.visual as Record<string, unknown> : {};
      block.title = visualTitle || visualKind.replaceAll('_', ' ');
      block.content = visualContent;
      block.visual = { ...oldVisual, kind: visualKind, purpose: visualContent || oldVisual.purpose || 'Représentation pédagogique.', alt_text: visualTitle || `Visuel pédagogique : ${visualKind.replaceAll('_', ' ')}`, data: { ...(data as Record<string, unknown>), canvas_background: visualBackground } };
    });
    setEditMessage(isEnglish ? 'Visual updated in this lesson level.' : 'Le visuel a été modifié dans ce niveau.');
  };
  const removeSelectedVisual = () => {
    const blockIndex = Number(visualTarget);
    if (!Number.isInteger(blockIndex)) return;
    updateLesson((lesson) => { lesson.sequence.splice(blockIndex, 1); });
    setVisualTarget('new'); setVisualDataJson(JSON.stringify(starterVisualData('reference_grid'), null, 2));
    setEditMessage(isEnglish ? 'Visual removed from this lesson level.' : 'Le visuel a été supprimé de ce niveau.');
  };
  const saveLessonDraft = async () => {
    if (!selected || !editContent) return;
    setEditBusy(true); setEditError(''); setEditMessage('');
    try {
      const version = { id: selected.id, topic_id: selected.topic_id, status: selected.status ?? 'draft', lesson_content: selected.lesson_content, updated_at: selected.updated_at ?? '', language: selected.language ?? 'fr' } as LessonVersion;
      const saved = await updateDraftVersion(version, editContent, getStoredStagingTopicKind(selected.lesson_content) ?? classifyStagingTopic(selected.topic_name), selected.language ?? 'fr');
      setDrafts((rows) => rows.map((row) => row.id === selected.id ? { ...row, lesson_content: saved.lesson_content as Draft['lesson_content'], updated_at: saved.updated_at, status: 'draft' } : row));
      setEditingId(''); setEditContent(null); setEditMessage(isEnglish ? 'Draft saved.' : 'Brouillon enregistré.');
    } catch (saveError) {
      setEditError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally { setEditBusy(false); }
  };

  return <main className="mx-auto max-w-[1500px] space-y-6 px-4 py-8 md:px-8">
    <PageMeta title={isEnglish ? 'Teacher review of lesson drafts' : 'Relecture des brouillons de leçons'} description={isEnglish ? 'Read-only review of Tutorly lesson drafts.' : 'Espace de lecture seule pour examiner les brouillons de leçons Tutorly.'} />
    <Helmet><meta name="robots" content="noindex,nofollow" /></Helmet>
    <header className="flex flex-wrap items-end justify-between gap-4"><div className="space-y-2"><Badge variant="outline">{copy.badge}</Badge><h1 className="text-3xl font-bold md:text-4xl">{copy.title}</h1><p className="max-w-3xl text-muted-foreground">{copy.intro}</p></div>{canEditLessons && <Button asChild><Link to="/admin/staging-lessons">Open Lesson Studio</Link></Button>}</header>
    {loading ? <Card><CardContent className="p-6 text-sm text-muted-foreground">{copy.loading}</CardContent></Card> : loadState !== 'ready' ? <Card><CardContent className="space-y-3 p-6 text-sm text-muted-foreground"><p>{loadState === 'missing_key' ? copy.missingKey : loadState === 'database_error' ? copy.databaseError : loadState === 'empty' ? copy.noDrafts : copy.invalid}</p>{loadState === 'missing_key' && <Button asChild><Link to="/auth" state={{ returnTo: '/teacher-review/drafts' }}>{copy.signIn}</Link></Button>}{loadState === 'empty' && <p>{copy.adminMode}</p>}</CardContent></Card> : <>
      {shareToken && !canEditLessons && <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><p className="text-sm text-muted-foreground">{copy.editSignIn}</p><Button asChild><Link to="/auth" state={{ returnTo: `/teacher-review/drafts${window.location.hash}` }}>{isEnglish ? 'Administrator sign in' : 'Connexion administrateur'}</Link></Button></CardContent></Card>}
      {!shareToken && canReviewAsAdmin && <Card><CardHeader><CardTitle>{copy.shareTitle}</CardTitle></CardHeader><CardContent className="space-y-3"><div className="flex flex-wrap gap-2"><Button onClick={() => void createShareLink()} disabled={shareBusy}>{copy.createLink}</Button>{shareUrl && <><Input readOnly value={shareUrl} aria-label={copy.shareTitle} className="min-w-[280px] flex-1" /><Button variant="outline" onClick={() => void copyShareLink()}>{shareCopied ? copy.copied : copy.copyLink}</Button></>}</div>{shareError && <p role="alert" className="text-sm text-destructive">{shareError}</p>}<div className="space-y-2"><p className="text-sm font-medium">{copy.activeLinks}</p>{shareLinks.filter((link) => !link.revokedAt && new Date(link.expiresAt).getTime() > Date.now()).map((link) => <div key={link.shareId} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2 text-sm"><span>{copy.created} {dateLabel(link.createdAt, i18n.resolvedLanguage || 'fr')} · {copy.created} {dateLabel(link.expiresAt, i18n.resolvedLanguage || 'fr')}</span><Button variant="outline" size="sm" onClick={() => void revokeShareLink(link.shareId)} disabled={shareBusy}>{copy.revoke}</Button></div>)}{shareLinks.every((link) => link.revokedAt || new Date(link.expiresAt).getTime() <= Date.now()) && <p className="text-sm text-muted-foreground">{copy.noActiveLinks}</p>}</div></CardContent></Card>}
      <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
      <Card className="lg:sticky lg:top-4"><CardHeader className="pb-3"><CardTitle className="text-lg">{copy.allDrafts} ({filteredDrafts.length}/{drafts.length})</CardTitle><p className="text-xs text-muted-foreground">{copy.refresh}</p></CardHeader><CardContent className="space-y-3">
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} aria-label={copy.searchLabel} />
        <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Subject' : 'Matière'}</span><select className="w-full rounded-md border bg-background px-3 py-2" value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)} aria-label={isEnglish ? 'Filter by subject' : 'Filtrer par matière'}><option value="all">{copy.allSubjects}</option>{subjects.map((subject) => <option key={subject} value={subject}>{subjectLabel(subject)}</option>)}</select></label>
        <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Curriculum level' : 'Niveau scolaire'}</span><select className="w-full rounded-md border bg-background px-3 py-2" value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} aria-label={isEnglish ? 'Filter by level' : 'Filtrer par niveau'}><option value="all">{copy.allLevels}</option>{levelsOptions.map((level) => <option key={level} value={level}>{getSchoolLevelLabel(level, i18n.resolvedLanguage || 'fr') || level}</option>)}</select></label>
        <p className="text-xs text-muted-foreground">{filteredDrafts.length} {filteredDrafts.length === 1 ? copy.version : copy.versions} {copy.shown}</p>
      <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1" role="list" aria-label={copy.draftsList}>{filteredDrafts.map((draft) => <button key={draft.id} type="button" role="listitem" aria-current={draft.id === selected?.id ? 'true' : undefined} onClick={() => { setSelectedId(draft.id); setLevelIndex(0); setEditingId(''); setEditContent(null); setEditError(''); }} className={`w-full rounded-lg border p-3 text-left transition-colors hover:bg-muted/60 ${draft.id === selected?.id ? 'border-primary bg-primary/5' : 'bg-background'}`}><span className="block font-semibold">{draft.topic_name}</span><span className="mt-1 block text-xs text-muted-foreground">{subjectLabel(draft.subject_name)} · {getSchoolLevelLabel(draft.curriculum_level_code, i18n.resolvedLanguage || 'fr') || copy.noLevel} · {dateLabel(draft.created_at, i18n.resolvedLanguage || 'fr')}</span><span className="mt-1 block font-mono text-[10px] text-muted-foreground">{copy.versionTag} {draft.id.slice(0, 8)}</span></button>)}{filteredDrafts.length === 0 && <p className="rounded border border-dashed p-4 text-sm text-muted-foreground">{copy.noMatch}</p>}</div>
      </CardContent></Card>
      {selected && current ? <section className="min-w-0 space-y-4" aria-label={`${copy.lesson} ${selected.topic_name}`}>
        <Card><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>{selected.topic_name}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{subjectLabel(selected.subject_name)} · {getSchoolLevelLabel(selected.curriculum_level_code, i18n.resolvedLanguage || 'fr') || copy.noLevel} · {copy.created} {dateLabel(selected.created_at, i18n.resolvedLanguage || 'fr')} · {copy.version} {selected.id}</p></div><div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{selected.status === 'validated' ? (isEnglish ? 'READY TO PUBLISH' : 'PRÊTE À PUBLIER') : copy.draft}</Badge>{canEditLessons && selected.status === 'draft' && <Button size="sm" onClick={beginEditing}>{isEnglish ? 'Edit lesson' : 'Modifier la leçon'}</Button>}{canPublishLessons && selected.status === 'validated' && <Button asChild size="sm" variant="outline"><Link to={`/admin/staging-lessons/preview/${selected.id}`}>{isEnglish ? 'Publish lesson' : 'Publier la leçon'}</Link></Button>}</div></div></CardHeader></Card>
        <nav className="flex flex-wrap gap-2" aria-label={copy.levels}>{levels.map((level, index) => <Button key={level.id ?? index} size="sm" variant={index === levelIndex ? 'default' : 'outline'} onClick={() => setLevelIndex(index)}>{copy.level} {level.level_number ?? index + 1}: {level.title ?? `${copy.lesson} ${index + 1}`}</Button>)}</nav>
        {canEditLessons && selected.status === 'draft' && <Card><CardHeader><CardTitle>{isEnglish ? 'Edit lesson text' : 'Modifier le texte de la leçon'}</CardTitle><p className="text-sm text-muted-foreground">{isEnglish ? 'Edit the lesson by section. Interactive activities and visuals are kept as they are.' : 'Modifiez la leçon par sections. Les activités interactives et les visuels sont conservés.'}</p></CardHeader><CardContent className="space-y-4">
          {editingId !== selected.id ? <Button onClick={beginEditing}>{isEnglish ? 'Edit text' : 'Modifier le texte'}</Button> : <>
            <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Lesson goal' : 'Objectif de la leçon'}</span><Textarea className="min-h-24" value={String((current.lesson as unknown as Record<string, unknown>).lesson_goal ?? '')} onChange={(event) => updateLesson((lesson) => { lesson.lesson_goal = event.target.value; })} /></label>
            <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Success criteria (one per line)' : 'Critères de réussite (un par ligne)'}</span><Textarea className="min-h-24" value={Array.isArray((current.lesson as unknown as Record<string, unknown>).success_criteria) ? ((current.lesson as unknown as Record<string, unknown>).success_criteria as string[]).join('\n') : ''} onChange={(event) => updateLesson((lesson) => { lesson.success_criteria = event.target.value.split('\n').map((line) => line.trim()).filter(Boolean); })} /></label>
            <div className="space-y-3">{current.lesson.sequence.map((block, blockIndex) => {
              const record = block as unknown as Record<string, unknown>;
              const name = String(record.title ?? record.question ?? record.type ?? `${copy.lesson} ${blockIndex + 1}`);
              const keyPoints = Array.isArray(record.key_points) ? record.key_points as Array<{ label?: string; text?: string }> : [];
              return <Card key={`${block.id}-${blockIndex}`}><details><summary className="cursor-pointer list-none p-4 font-semibold">{isEnglish ? `Section ${blockIndex + 1} · ${name}` : `Étape ${blockIndex + 1} · ${name}`}</summary><CardContent className="space-y-3">
                {typeof record.title === 'string' && <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Title' : 'Titre'}</span><Input value={record.title} onChange={(event) => updateBlock(blockIndex, (value) => { value.title = event.target.value; })} /></label>}
                {typeof record.content === 'string' && <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Explanation or instructions' : 'Explication ou consigne'}</span><Textarea className="min-h-32" value={record.content} onChange={(event) => updateBlock(blockIndex, (value) => { value.content = event.target.value; })} /></label>}
                {typeof record.question === 'string' && <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Question' : 'Question'}</span><Textarea className="min-h-24" value={record.question} onChange={(event) => updateBlock(blockIndex, (value) => { value.question = event.target.value; })} /></label>}
                {typeof record.explanation === 'string' && <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Explanation' : 'Explication'}</span><Textarea className="min-h-24" value={record.explanation} onChange={(event) => updateBlock(blockIndex, (value) => { value.explanation = event.target.value; })} /></label>}
                {keyPoints.length > 0 && <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Key points (one per line)' : 'Points à retenir (un par ligne)'}</span><Textarea className="min-h-28" value={keyPoints.map((point) => `${point.label ?? ''}: ${point.text ?? ''}`).join('\n')} onChange={(event) => updateBlock(blockIndex, (value) => { const previous = Array.isArray(value.key_points) ? value.key_points as Array<{ label?: string; text?: string }> : []; value.key_points = event.target.value.split('\n').map((line, index) => { const separator = line.indexOf(':'); return separator > 0 ? { label: line.slice(0, separator).trim(), text: line.slice(separator + 1).trim() } : { label: previous[index]?.label ?? `${isEnglish ? 'Point' : 'Point'} ${index + 1}`, text: line.trim() }; }).filter((point) => point.text); })} /></label>}
                {typeof record.takeaway === 'string' && <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Takeaway' : 'À retenir'}</span><Textarea className="min-h-20" value={record.takeaway} onChange={(event) => updateBlock(blockIndex, (value) => { value.takeaway = event.target.value; })} /></label>}
              </CardContent></details></Card>;
            })}</div>
            <Card className="border-primary/30"><CardHeader><CardTitle>{isEnglish ? 'Graphs and figures' : 'Graphiques et figures'}</CardTitle><p className="text-sm text-muted-foreground">{isEnglish ? 'Edit a visual already in this level, or add any supported graph or figure.' : 'Modifiez un visuel de ce niveau ou ajoutez un graphique ou une figure disponible.'}</p></CardHeader><CardContent className="space-y-3">
              <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Visual to edit' : 'Visuel à modifier'}</span><select className="w-full rounded-md border bg-background px-3 py-2" value={visualTarget} onChange={(event) => selectVisualTarget(event.target.value)} aria-label={isEnglish ? 'Visual to edit' : 'Visuel à modifier'}><option value="new">{isEnglish ? '+ Add a new visual' : '+ Ajouter un nouveau visuel'}</option>{current.lesson.sequence.map((block, index) => { const record = block as unknown as Record<string, unknown>; const visual = record.visual && typeof record.visual === 'object' ? record.visual as Record<string, unknown> : null; return visual ? <option key={`${block.id}-visual`} value={String(index)}>{isEnglish ? `Edit · ${String(record.title ?? visual.kind ?? `Visual ${index + 1}`)}` : `Modifier · ${String(record.title ?? visual.kind ?? `Visuel ${index + 1}`)}`}</option> : null; })}</select></label>
              <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Graph or figure type' : 'Type de graphique ou de figure'}</span><select className="w-full rounded-md border bg-background px-3 py-2" value={visualKind} onChange={(event) => { const kind = event.target.value as (typeof VISUAL_KINDS)[number]; setVisualKind(kind); setVisualDataJson(JSON.stringify(starterVisualData(kind), null, 2)); }} aria-label={isEnglish ? 'Graph or figure type' : 'Type de graphique ou de figure'}>{VISUAL_KINDS.map((kind) => <option key={kind} value={kind}>{kind.replaceAll('_', ' ')}</option>)}</select></label>
              <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Page background' : 'Fond de page'}</span><select className="w-full rounded-md border bg-background px-3 py-2" value={visualBackground} onChange={(event) => setVisualBackground(event.target.value as 'blank' | 'math_grid')} aria-label={isEnglish ? 'Page background' : 'Fond de page'}><option value="math_grid">{isEnglish ? 'Mathematical reference grid' : 'Repère mathématique gradué'}</option><option value="blank">{isEnglish ? 'Blank page' : 'Page blanche'}</option></select></label>
              <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Visual title' : 'Titre du visuel'}</span><Input value={visualTitle} onChange={(event) => setVisualTitle(event.target.value)} /></label>
              <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Instruction or caption' : 'Consigne ou légende'}</span><Textarea className="min-h-20" value={visualContent} onChange={(event) => setVisualContent(event.target.value)} /></label>
              <label className="block space-y-1 text-sm"><span>{isEnglish ? 'Visual data (JSON)' : 'Données du visuel (JSON)'}</span><Textarea className="min-h-48 font-mono text-xs" value={visualDataJson} onChange={(event) => setVisualDataJson(event.target.value)} spellCheck={false} /></label>
              {visualTarget === 'new' ? <><label className="block space-y-1 text-sm"><span>{isEnglish ? 'Insert after' : 'Insérer après'}</span><select className="w-full rounded-md border bg-background px-3 py-2" value={visualInsertAfter} onChange={(event) => setVisualInsertAfter(event.target.value)}><option value="end">{isEnglish ? 'End of this level' : 'Fin de ce niveau'}</option>{current.lesson.sequence.map((block, index) => <option key={`${block.id}-place`} value={String(index)}>{index + 1}. {String((block as unknown as Record<string, unknown>).title ?? block.type)}</option>)}</select></label><Button variant="outline" onClick={() => applyVisual(true)}>{isEnglish ? 'Add graph or figure to lesson' : 'Ajouter le graphique ou la figure à la leçon'}</Button></> : <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => applyVisual(false)}>{isEnglish ? 'Apply visual changes' : 'Appliquer les modifications au visuel'}</Button><Button variant="destructive" onClick={removeSelectedVisual}>{isEnglish ? 'Remove visual' : 'Supprimer le visuel'}</Button></div>}
            </CardContent></Card>
            <div className="flex flex-wrap gap-2"><Button onClick={() => void saveLessonDraft()} disabled={editBusy}>{editBusy ? (isEnglish ? 'Saving…' : 'Enregistrement…') : (isEnglish ? 'Save draft' : 'Enregistrer le brouillon')}</Button><Button variant="outline" onClick={() => { setEditingId(''); setEditContent(null); setEditError(''); }}>{isEnglish ? 'Cancel' : 'Annuler'}</Button></div>
            {editError && <p role="alert" className="text-sm text-destructive">{editError}</p>}
          </>}
          {editingId !== selected.id && editMessage && <p role="status" className="text-sm text-emerald-700">{editMessage}</p>}
        </CardContent></Card>}
        <Card><CardHeader><CardTitle>{current.title ?? `Niveau ${levelIndex + 1}`}</CardTitle></CardHeader><CardContent><LessonV2Player topicId={selected.topic_id} topicName={selected.topic_name} lesson={{ version: '2.0', ...current.lesson } as LessonV2} readOnly /></CardContent></Card>
      </section> : <Card><CardContent className="p-8 text-sm text-muted-foreground">{copy.noDrafts}</CardContent></Card>}
      </div>
    </>}
  </main>;
}
