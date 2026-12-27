import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { LessonV2Player } from '@/components/learning/LessonV2Player';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PageMeta } from '@/components/seo/PageMeta';
import { storedGeometryVisualFixture } from '@/components/admin/learning/geometryLesson.fixture';
import { geometryDraftLesson } from '@/components/admin/learning/geometryDraft';
import { discoverLessonVisuals } from '@/components/admin/learning/GeneratedLessonsPage';
import { assertExplicitStagingTopicId, classifyStagingTopic, getStoredStagingMetadata, getStoredStagingTopicKind, publishValidatedDraft, updateDraftVersion, validateSavedDraft, validateLessonVersion, type LessonVersion } from '@/services/lessonVersionWorkflow';
import { runBulkStagingGeneration, type BulkStagingProgress, type BulkStagingResult } from '@/services/bulkStagingLessonWorkflow';
import { runStagingHealthcheck, type StagingHealthcheckResult } from '@/services/stagingHealthcheck';
import type { LessonV2, LessonV21 } from '@/types/lesson-generator';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { VISUAL_KINDS } from '@/components/learning/PedagogicalVisual';
import { SOLID_GALLERY_FIXTURES } from '../../../shared/solid-visual-contract';

type Topic = { id: string; name: string; curriculum_level_code: string | null; subject_name: string; domain_name: string; linked_objectives: string[]; linked_objective_count: number };
type DraftRow = Pick<LessonVersion, 'id' | 'topic_id' | 'status' | 'lesson_content' | 'created_at' | 'updated_at' | 'language'>;

function parseLesson(value: unknown): LessonV21 | null {
  if (typeof value === 'string') {
    try { return JSON.parse(value) as LessonV21; } catch { return null; }
  }
  return value && typeof value === 'object' ? value as LessonV21 : null;
}

export function starterVisualData(kind: string): Record<string, unknown> {
  const examples: Record<string, Record<string, unknown>> = {
    reference_grid: { rows: ['A', 'B', 'C', 'D'], columns: ['1', '2', '3', '4'], cells: [{ row: 'B', column: '3', label: '★' }] },
    bar_chart: { labels: ['Lundi', 'Mardi', 'Mercredi'], values: [2, 4, 3], title: 'Exemple de diagramme' },
    line_chart: { labels: ['1', '2', '3'], values: [2, 4, 3], title: 'Exemple de graphique' },
    number_line: { min: 0, max: 10, step: 1, value: 4 },
    fraction_bar: { numerator: 1, denominator: 4 }, fraction_circle: { numerator: 1, denominator: 4 },
    clock: { hour: 3, minute: 15 }, timeline: { units: ['début', 'milieu', 'fin'] },
    diagram: { points: [{ x: 45, y: 120, label: 'A' }, { x: 150, y: 50, label: 'B' }], segments: [{ from: 'A', to: 'B' }] },
    coordinate_plane: { minX: -2, maxX: 2, minY: -2, maxY: 2 },
    table: { items: [{ label: 'Ligne 1' }, { label: 'Ligne 2' }] }, equation: { text: '3 + 2 = 5' },
    circle: { center: { x: 150, y: 90, label: 'O' }, radius: 50, radiusEnd: { x: 200, y: 90, label: 'A' } },
    angle: { vertex: { x: 100, y: 130, label: 'O' }, rays: [{ x: 100, y: 35, label: 'A' }, { x: 200, y: 130, label: 'B' }], degrees: 90, rightAngle: true },
    polygon: { shape: 'triangle', vertices: [{ x: 60, y: 150, label: 'A' }, { x: 150, y: 30, label: 'B' }, { x: 240, y: 150, label: 'C' }] },
    symmetry: { axis: { x: 150 }, grid: { width: 8, height: 8 }, figure: [{ x: 60, y: 60 }, { x: 90, y: 30 }, { x: 110, y: 70 }], symmetric_figure: [{ x: 240, y: 60 }, { x: 210, y: 30 }, { x: 190, y: 70 }] },
    geometric_solid: SOLID_GALLERY_FIXTURES.cube, solid_section: SOLID_GALLERY_FIXTURES.cube,
    unit_conversion: { from: 'm', to: 'cm', factor: 100 }, measurement: { items: [{ label: '1 m = 100 cm' }] },
    groups: { groups: [{ label: 'Groupe', count: 3 }] }, comparison: { items: [{ label: '3' }, { label: '5' }] },
    part_whole: { items: [{ label: 'partie' }, { label: 'tout' }] }, sequence: { items: [{ label: 'Étape 1' }, { label: 'Étape 2' }] },
    triangle: { shape: 'triangle', vertices: [{ x: 60, y: 150, label: 'A' }, { x: 150, y: 30, label: 'B' }, { x: 240, y: 150, label: 'C' }] },
    rectangle: { shape: 'rectangle', vertices: [{ x: 60, y: 40, label: 'A' }, { x: 240, y: 40, label: 'B' }, { x: 240, y: 150, label: 'C' }, { x: 60, y: 150, label: 'D' }] },
  };
  return examples[kind] ?? { items: [{ label: 'Élément 1' }, { label: 'Élément 2' }] };
}

export function playerLesson(level: LessonV21['levels'][number]): LessonV2 {
  return { version: '2.0', ...level.lesson } as LessonV2;
}

export function previewVisualKinds(lesson: unknown): string[] {
  return discoverLessonVisuals(lesson).map(({ visual }) => String(visual.kind));
}

export function previewReviewWarnings(lesson: unknown) {
  return getStoredStagingMetadata(lesson)?.pedagogicalWarnings ?? [];
}

export function findMissingVisualReferences(lesson: unknown): string[] {
  const levels = (lesson as { levels?: Array<{ level_number?: number; lesson?: { sequence?: Array<Record<string, unknown>> } }> } | null)?.levels ?? [];
  const explicitReference = /(?:voir|observe[rz]?|regarde[rz]?|lis|repère[rz]?|comme indiqué|ci-dessous|ci-dessus).{0,55}(?:graphique|graphe|diagramme|schéma|figure|tableau|courbe|grille)|(?:graphique|graphe|diagramme|schéma|figure|tableau|courbe|grille).{0,35}(?:ci-dessous|ci-dessus|suivant|ci-contre)/i;
  return levels.flatMap((level, levelIndex) => (level.lesson?.sequence ?? []).flatMap((block, blockIndex) => {
    if (block.visual) return [];
    const text = [block.title, block.content, block.context, block.question, block.representation].filter((value): value is string => typeof value === 'string').join(' ');
    return explicitReference.test(text) ? [`Niveau ${level.level_number ?? levelIndex + 1}, bloc ${blockIndex + 1}: une figure ou un graphique est mentionné sans visuel joint.`] : [];
  }));
}

export const providerFreeFourLevelLesson = {
  ...geometryDraftLesson,
  levels: [1, 2, 3, 4].map((levelNumber) => ({ ...geometryDraftLesson.levels[0], id: `provider-free-level-${levelNumber}`, level_number: levelNumber })),
};

export function topicIds(topics: Topic[], selected: Set<string>): string[] {
  return topics.filter((topic) => selected.has(topic.id)).map((topic) => topic.id);
}

function diagnostics(result: BulkStagingResult): string {
  if (result.status === 'saved') return `Saved draft ${result.version?.id ?? 'unknown'} · providerCalls=${result.providerCalls ?? 0} · requestId=${result.requestId ?? 'not returned'}${result.build ? ` · build=${result.build}` : ''}${result.promptVersion ? ` · promptVersion=${result.promptVersion}` : ''}`;
  const failure = result.failure;
  const calls = failure?.providerCallsKnown === false || failure?.providerCalls === undefined ? 'inconnu' : String(failure.providerCalls);
  const progress = failure?.lastKnownProgress && !failure.lastKnownProgress.confirmed ? ' · aucun niveau ni appel confirmé par Edge' : '';
  return `${failure?.failureStage ?? 'unknown'} · ${failure?.technicalDiagnostic ?? 'No diagnostic'} · providerCalls=${calls}${progress}${failure?.requestId ? ` · requestId=${failure.requestId}` : ''}${failure?.build ? ` · build=${failure.build}` : ''}${failure?.promptVersion ? ` · promptVersion=${failure.promptVersion}` : ''}`;
}

function validationSummary(result: BulkStagingResult): string {
  const validation = result.validation;
  if (!validation) return 'Validation metadata unavailable';
  return [
    `canonical=${validation.canonicalValid}`,
    `pedagogical=${validation.pedagogicalValid}`,
    `prerequisite=${validation.prerequisiteValid ?? validation.canonicalValid}`,
    `geometry=${validation.geometryValid}`,
    `interaction=${validation.interactionValid ?? validation.canonicalValid}`,
  ].join(' · ');
}

export function StagingLessonWorkflowPage() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [progress, setProgress] = useState<BulkStagingProgress | null>(null);
  const [results, setResults] = useState<BulkStagingResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [healthcheckLoading, setHealthcheckLoading] = useState(false);
  const [healthcheck, setHealthcheck] = useState<StagingHealthcheckResult | null>(null);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dryRun = searchParams.get('dryRun') === '1';

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error: queryError } = await supabase.from('topics').select('id,name,curriculum_level_code,curriculum_subject_id,curriculum_domain_id,topic_objective_links(objective_id)').order('name');
      if (!active) return;
      if (queryError) setError(queryError.message);
      else {
        const rows = data ?? [];
        const subjectIds = [...new Set(rows.map((topic) => topic.curriculum_subject_id).filter((id): id is string => Boolean(id)))];
        const domainIds = [...new Set(rows.map((topic) => topic.curriculum_domain_id).filter((id): id is string => Boolean(id)))];
        const objectiveIds = [...new Set(rows.flatMap((topic) => (topic.topic_objective_links ?? []).map((link) => link.objective_id)))];
        const [subjectsResult, domainsResult] = await Promise.all([
          subjectIds.length ? supabase.from('subjects').select('id,name').in('id', subjectIds) : Promise.resolve({ data: [], error: null }),
          domainIds.length ? supabase.from('domains').select('id,label').in('id', domainIds) : Promise.resolve({ data: [], error: null }),
        ]);
        const subjectsById = new Map((subjectsResult.data ?? []).map((subject) => [subject.id, subject.name]));
        const domainsById = new Map((domainsResult.data ?? []).map((domain) => [domain.id, domain.label ?? domain.id]));
        const objectiveResult = objectiveIds.length ? await supabase.from('objectives').select('id,text').in('id', objectiveIds) : { data: [], error: null };
        const objectivesById = new Map((objectiveResult.data ?? []).map((objective) => [objective.id, objective.text]));
        setTopics(rows.map((topic) => {
          const links = topic.topic_objective_links ?? [];
          const linked_objectives = links.map((link) => objectivesById.get(link.objective_id) ?? 'Linked objective text unavailable');
          return { id: topic.id, name: topic.name, curriculum_level_code: topic.curriculum_level_code, subject_name: topic.curriculum_subject_id ? subjectsById.get(topic.curriculum_subject_id) ?? 'Subject missing' : 'Subject not linked', domain_name: topic.curriculum_domain_id ? domainsById.get(topic.curriculum_domain_id) ?? 'Domain not found' : 'Domain not linked', linked_objectives, linked_objective_count: links.length };
        }));
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  const selectedTopics = useMemo(() => topics.filter((topic) => selected.has(topic.id)), [topics, selected]);
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  const run = async () => {
    setError(null); setResults([]); setProgress(null);
    try {
      if (selected.size === 0) throw new Error('staging_topic_id_required: choose at least one topic explicitly.');
      if (mode === 'single' && selected.size !== 1) throw new Error('single_topic_required: select exactly one topic.');
      const ids = topicIds(topics, selected);
      ids.forEach((id) => assertExplicitStagingTopicId(id));
      const output = await runBulkStagingGeneration(selectedTopics, setProgress, {
        dryRun,
        dryRunContent: providerFreeFourLevelLesson,
      });
      setResults(output);
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : JSON.stringify(runError));
    }
  };

  const checkFunction = async () => {
    setHealthcheckLoading(true);
    try { setHealthcheck(await runStagingHealthcheck()); }
    catch { setHealthcheck({ httpStatus: null, requestId: null, headerRequestId: null, requestIdMatches: null, build: null, promptVersion: null, providerCalls: null, databaseWrite: null, errorCode: 'healthcheck_failed', errorMessage: 'Healthcheck request failed.' }); }
    finally { setHealthcheckLoading(false); }
  };

  return <div className="space-y-6">
    <PageMeta title="Staging lesson versions" description="Generate isolated validated lesson-version drafts" />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><Badge variant="outline">ADMIN · STAGING ONLY</Badge><h1 className="mt-2 text-3xl font-bold">New lesson-version workflow</h1><p className="text-muted-foreground">Independent from the legacy bulk generator. Drafts are saved only to topic_lesson_versions.</p></div>
      <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/teacher-review/drafts">Review teacher drafts</Link></Button><Button asChild variant="outline"><Link to="/admin/generated-lessons">Legacy generator and reviews</Link></Button></div>
    </div>
    <Card><CardHeader><CardTitle>1. Choose explicit topic UUIDs</CardTitle></CardHeader><CardContent className="space-y-3">
      <div className="flex gap-2"><Button variant={mode === 'single' ? 'default' : 'outline'} onClick={() => setMode('single')}>Single topic</Button><Button variant={mode === 'bulk' ? 'default' : 'outline'} onClick={() => setMode('bulk')}>Bulk topics</Button></div>
      {loading ? <p>Loading topics…</p> : <div className="grid gap-2 md:grid-cols-2">{topics.map((topic) => <label key={topic.id} className="flex items-start gap-3 rounded border p-3"><input type="checkbox" checked={selected.has(topic.id)} onChange={() => toggle(topic.id)} /><span><span className="block font-medium">{topic.name}</span><span className="block text-xs text-muted-foreground">{topic.curriculum_level_code ?? 'Level missing'} · {topic.subject_name} · {topic.domain_name}</span><span className={`block text-xs ${topic.linked_objective_count === 0 ? 'font-medium text-destructive' : 'text-muted-foreground'}`}>{topic.linked_objective_count === 0 ? 'No linked curriculum objectives; generation needs careful mapping review.' : `${topic.linked_objective_count} linked curriculum objective(s)`}</span>{topic.linked_objectives.length > 0 && <span className="mt-1 block max-w-xl text-xs text-muted-foreground">{topic.linked_objectives.slice(0, 2).join(' · ')}{topic.linked_objectives.length > 2 ? ` · +${topic.linked_objectives.length - 2} more` : ''}</span>}</span></label>)}</div>}
      <p className="text-xs text-muted-foreground">Explicit topic UUIDs are required. Fixture topics are rejected before any provider call.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button onClick={run} disabled={loading || progress?.status === 'generating' || progress?.status === 'validating'}>{dryRun ? 'Run provider-free dry-run' : mode === 'single' ? 'Generate one draft' : 'Generate selected drafts'}</Button>
      <Button variant="outline" onClick={checkFunction} disabled={healthcheckLoading} data-testid="staging-healthcheck">{healthcheckLoading ? 'Vérification…' : 'Vérifier la fonction'}</Button>
      {healthcheck && <div className="rounded border p-3 text-sm" data-testid="staging-healthcheck-result"><p>HTTP status: {healthcheck.httpStatus ?? 'inconnu'}</p><p>requestId: {healthcheck.requestId ?? 'non retourné'}</p><p>x-request-id concordant: {healthcheck.requestIdMatches === null ? 'non vérifiable' : healthcheck.requestIdMatches ? 'oui' : 'non'}</p><p>build: {healthcheck.build ?? 'non retourné'}</p><p>promptVersion: {healthcheck.promptVersion ?? 'non retourné'}</p><p>providerCalls: {healthcheck.providerCalls ?? 'non retourné'}</p><p>databaseWrite: {healthcheck.databaseWrite === null ? 'non retourné' : String(healthcheck.databaseWrite)}</p>{healthcheck.errorCode && <p role="alert">{healthcheck.errorCode}: {healthcheck.errorMessage}</p>}</div>}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>2. Progress and diagnostics</CardTitle></CardHeader><CardContent className="space-y-3">
      {progress && <div data-testid="staging-progress" className="rounded border p-3 text-sm"><p>Topic {progress.topicIndex} of {progress.totalTopics}</p><p>{progress.confirmed || progress.status === 'saved' ? `Level ${progress.level} of ${progress.totalLevels}` : 'Level: awaiting Edge response'}</p><p>Provider calls: {progress.confirmed || progress.status === 'saved' ? progress.providerCalls : 'unknown until Edge responds'}</p><p>Status: {progress.status}</p><p className="text-xs text-muted-foreground">{progress.topicId} · {progress.topicTitle}</p></div>}
      {results.map((result) => <div key={result.topicId} className="rounded border p-3 text-sm"><p className="font-medium">{result.topicTitle} · {result.topicId}</p><p>Status: {result.status}</p><p>{diagnostics(result)}</p>{result.status === 'saved' && <p className="text-xs text-muted-foreground">{validationSummary(result)}</p>}{result.levelResults && <div className="mt-2 space-y-1 text-xs" data-testid={`level-results-${result.topicId}`}><p className="font-medium">Per-level results</p>{result.levelResults.map((level) => <p key={String(level.level)}>Level {String(level.level)}: {String(level.status)} · calls={String(level.providerCalls)} · canonical={String(level.canonicalValid ?? 'n/a')} · pedagogical={String(level.pedagogicalValid ?? 'n/a')} · prerequisite={String(level.prerequisiteValid ?? 'n/a')} · geometry={String(level.geometryValid ?? 'n/a')} · interaction={String(level.interactionValid ?? 'n/a')}{Array.isArray(level.diagnostics) && level.diagnostics.length > 0 ? ` · ${level.diagnostics.join(' | ')}` : ''}</p>)}</div>}{result.version && <Button size="sm" variant="outline" className="mt-2" onClick={() => navigate(`/admin/staging-lessons/preview/${result.version?.id}`)}>Open draft preview</Button>}</div>)}
      {!progress && results.length === 0 && <p className="text-sm text-muted-foreground">No run started.</p>}
    </CardContent></Card>
  </div>;
}

export function StagingLessonDraftPreviewPage() {
  const { versionId } = useParams();
  const [row, setRow] = useState<DraftRow | null>(null);
  const [topic, setTopic] = useState<{ name: string; curriculum_subject_id: string | null } | null>(null);
  const [levelIndex, setLevelIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { hasPermission } = useAdminAuth();
  const [editing, setEditing] = useState(false);
  const [editJson, setEditJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [gridRows, setGridRows] = useState('A, B, C, D');
  const [gridColumns, setGridColumns] = useState('1, 2, 3, 4');
  const [visualKind, setVisualKind] = useState<string>('bar_chart');
  const [visualDataJson, setVisualDataJson] = useState(() => JSON.stringify(starterVisualData('bar_chart'), null, 2));
  const [visualInsertAfter, setVisualInsertAfter] = useState('end');

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!versionId) { setError('Draft version ID is required.'); setLoading(false); return; }
      const result = await supabase.from('topic_lesson_versions').select('id,topic_id,status,lesson_content,created_at,updated_at,language').eq('id', versionId).maybeSingle();
      if (!active) return;
      if (result.error) setError(result.error.message);
      else if (!result.data) setError('Draft version not found.');
      else {
        setRow(result.data as DraftRow);
        setEditJson(JSON.stringify(result.data.lesson_content, null, 2));
        const topicResult = await supabase.from('topics').select('name,curriculum_subject_id').eq('id', result.data.topic_id).maybeSingle();
        if (topicResult.error) setError(topicResult.error.message);
        else setTopic(topicResult.data);
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, [versionId]);

  if (loading) return <div className="p-6">Loading draft preview…</div>;
  if (error || !row || !topic) return <div className="space-y-4"><PageMeta title="Draft preview" description="Protected staging draft preview" /><p role="alert" className="text-destructive">{error ?? 'Draft unavailable.'}</p><Button asChild variant="outline"><Link to="/admin/staging-lessons">Back to staging workflow</Link></Button></div>;
  const parsedEditContent = editing ? (() => { try { return JSON.parse(editJson) as LessonV21; } catch { return null; } })() : parseLesson(row.lesson_content);
  const lesson = parsedEditContent ?? parseLesson(row.lesson_content);
  if (!lesson) return <p role="alert">Draft lesson content is not valid JSON.</p>;
  const levels = Array.isArray(lesson.levels) ? lesson.levels : [];
  const current = levels[levelIndex];
  const validation = validateLessonVersion(row.lesson_content, { topicKind: getStoredStagingTopicKind(row.lesson_content) ?? classifyStagingTopic(topic.name) });
  const reviewWarnings = previewReviewWarnings(row.lesson_content);
  const missingVisualReferences = findMissingVisualReferences(row.lesson_content);
  const kinds = levels.flatMap((level) => previewVisualKinds(level.lesson));
  if (!current) return <p role="alert">Draft has no lesson levels.</p>;
  if (!validation.canonicalValid && !editing) return <div className="space-y-4" data-testid="invalid-staging-preview" role="alert">
    <PageMeta title="Draft preview unavailable" description="Invalid lesson-version draft" />
    <p className="font-semibold">This draft cannot be previewed until its canonical lesson contract is valid.</p>
    {[...validation.canonicalIssues, ...validation.pedagogicalIssues, ...validation.geometryIssues].map((issue, index) => <p key={`${issue.path}-${index}`}>{issue.path}: {issue.message}</p>)}
    <Button asChild variant="outline"><Link to="/admin/staging-lessons">Back to staging workflow</Link></Button>
  </div>;
  const insertReferenceGrid = () => {
    if (!lesson || !current) return;
    const rows = gridRows.split(',').map((value) => value.trim()).filter(Boolean);
    const columns = gridColumns.split(',').map((value) => value.trim()).filter(Boolean);
    if (!rows.length || !columns.length || rows.length > 12 || columns.length > 12) { setActionError('Enter between 1 and 12 row labels and 1 and 12 column labels.'); return; }
    const next = structuredClone(lesson);
    const target = next.levels[levelIndex];
    const block = { id: `teacher-grid-${crypto.randomUUID()}`, type: 'visual', title: 'Grille de repérage', content: 'Observe les lettres des lignes et les nombres des colonnes pour repérer une case.', visual: { kind: 'reference_grid', purpose: 'Repérer une case à partir d’une lettre et d’un nombre.', alt_text: `Grille de ${rows.length} lignes et ${columns.length} colonnes, lignes ${rows.join(', ')}, colonnes ${columns.join(', ')}`, data: { rows, columns, cells: [] } } } as never;
    if (visualInsertAfter === 'end') target.lesson.sequence.push(block);
    else target.lesson.sequence.splice(Number(visualInsertAfter) + 1, 0, block);
    setEditJson(JSON.stringify(next, null, 2));
    setActionError(''); setActionMessage('Grid added to the selected lesson level.');
  };
  const insertSelectedVisual = () => {
    if (!lesson || !parsedEditContent) return;
    let data: unknown;
    try { data = JSON.parse(visualDataJson); } catch { setActionError('Visual data must be valid JSON.'); return; }
    const next = structuredClone(parsedEditContent);
    const block = { id: `teacher-visual-${crypto.randomUUID()}`, type: 'visual', title: visualKind.replace('_', ' '), content: 'Observe le visuel et utilise ses repères pour comprendre la notion.', visual: { kind: visualKind as never, purpose: 'Représentation ajoutée par l’enseignant.', alt_text: `Visuel pédagogique : ${visualKind.replace('_', ' ')}`, data } } as never;
    if (visualInsertAfter === 'end') next.levels[levelIndex].lesson.sequence.push(block);
    else next.levels[levelIndex].lesson.sequence.splice(Number(visualInsertAfter) + 1, 0, block);
    setEditJson(JSON.stringify(next, null, 2)); setActionError(''); setActionMessage('Visual added to the selected lesson level.');
  };
  const saveDraft = async () => {
    if (!row || !parsedEditContent) { setActionError('The lesson JSON must be valid before saving.'); return; }
    setBusy(true); setActionError(''); setActionMessage('');
    try {
      const updated = await updateDraftVersion(row as LessonVersion, parsedEditContent, getStoredStagingTopicKind(row.lesson_content) ?? classifyStagingTopic(topic.name), row.language ?? 'fr');
      setRow(updated as DraftRow); setEditJson(JSON.stringify(updated.lesson_content, null, 2)); setEditing(false); setActionMessage('Draft saved and lesson checks passed.');
    } catch (saveError) { setActionError(saveError instanceof Error ? saveError.message : String(saveError)); }
    finally { setBusy(false); }
  };
  const validateDraft = async () => {
    if (!row) return;
    setBusy(true); setActionError(''); setActionMessage('');
    try { const validated = await validateSavedDraft(row as LessonVersion, getStoredStagingTopicKind(row.lesson_content) ?? classifyStagingTopic(topic.name)); setRow(validated as DraftRow); setActionMessage('Lesson checks passed; this draft is ready to publish.'); }
    catch (validationError) { setActionError(validationError instanceof Error ? validationError.message : String(validationError)); }
    finally { setBusy(false); }
  };
  const publishDraft = async () => {
    if (!row || !lesson || !window.confirm('Publish this validated lesson version to students?')) return;
    setBusy(true); setActionError(''); setActionMessage('');
    try { const published = await publishValidatedDraft(row.id, row.topic_id, lesson, true, getStoredStagingTopicKind(row.lesson_content) ?? classifyStagingTopic(topic.name)); setRow(published as DraftRow); setActionMessage('Lesson published.'); }
    catch (publishError) { setActionError(publishError instanceof Error ? publishError.message : String(publishError)); }
    finally { setBusy(false); }
  };
  return <div className="space-y-6">
    <PageMeta title={`Draft preview · ${topic.name}`} description="Protected admin preview using the student lesson player" />
    <div className="flex flex-wrap items-center justify-between gap-3"><div><Badge variant="outline">LESSON STUDIO · {String(row.status).toUpperCase()}</Badge><h1 className="mt-2 text-3xl font-bold">{topic.name}</h1><p className="text-xs text-muted-foreground">{row.id} · topic {row.topic_id} · status={row.status}</p></div><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/admin/staging-lessons">Generate lessons</Link></Button><Button asChild variant="outline"><Link to="/teacher-review/drafts">Review drafts</Link></Button></div></div>
    <Card><CardHeader><CardTitle>Validation and visual inventory</CardTitle></CardHeader><CardContent className="space-y-2 text-sm"><p>Canonical: {String(validation.canonicalValid)} · pedagogical: {String(validation.pedagogicalValid)} · prerequisite: {String(validation.prerequisiteValid ?? validation.canonicalValid)} · geometry: {String(validation.geometryValid)} · interaction: {String(validation.interactionValid ?? validation.canonicalValid)}</p><p>All levels: {levels.length} · visuals: {kinds.length}</p><p data-testid="draft-visual-kinds">{kinds.join(', ')}</p></CardContent></Card>
    {reviewWarnings.length > 0 && <Card data-testid="staging-review-warnings"><CardHeader><CardTitle>Pedagogical review warnings</CardTitle></CardHeader><CardContent className="space-y-1 text-sm"><p>Review required: lexical similarity was detected; blocking validation still passed.</p>{reviewWarnings.map((warning) => <p key={`${warning.path}:${warning.message}`}>{warning.path}: {warning.message}</p>)}</CardContent></Card>}
    {missingVisualReferences.length > 0 && <Card data-testid="missing-visual-references"><CardHeader><CardTitle>References that may need a visual</CardTitle></CardHeader><CardContent className="space-y-1 text-sm"><p>Check that each referenced graph or figure is actually present in the student lesson.</p>{missingVisualReferences.map((warning) => <p key={warning}>{warning}</p>)}</CardContent></Card>}
    <div className="flex flex-wrap gap-2">{levels.map((level, index) => <Button key={level.id ?? index} size="sm" variant={index === levelIndex ? 'default' : 'outline'} onClick={() => setLevelIndex(index)}>Niveau {level.level_number ?? index + 1}: {level.title}</Button>)}</div>
    {(hasPermission('content.write') && row.status === 'draft' || row.status === 'validated' && hasPermission('content.publish')) && <Card><CardHeader><CardTitle>Lesson review and publication</CardTitle></CardHeader><CardContent className="space-y-3">
      {hasPermission('content.write') && row.status === 'draft' && (!editing ? <Button onClick={() => { setEditing(true); setActionError(''); setActionMessage(''); }}>Edit lesson</Button> : <>
        <p className="text-sm text-muted-foreground">Edit the lesson JSON directly, or insert a classroom reference grid into the selected level. The student preview below updates as you edit.</p>
        {!parsedEditContent && <p role="alert" className="text-sm text-destructive">The current edit is not valid JSON yet. Correct it before saving or inserting a visual.</p>}
        <div className="space-y-2 rounded-lg border p-3"><label className="block space-y-1 text-sm"><span>Visual type</span><select className="w-full rounded-md border bg-background px-3 py-2" value={visualKind} onChange={(event) => { setVisualKind(event.target.value); setVisualDataJson(JSON.stringify(starterVisualData(event.target.value), null, 2)); }} aria-label="Visual type">{VISUAL_KINDS.map((kind) => <option key={kind} value={kind}>{kind.replace('_', ' ')}</option>)}</select></label><label className="block space-y-1 text-sm"><span>Insert after this lesson block</span><select className="w-full rounded-md border bg-background px-3 py-2" value={visualInsertAfter} onChange={(event) => setVisualInsertAfter(event.target.value)} aria-label="Insert visual after block"><option value="end">End of this level</option>{current.lesson.sequence.map((block, index) => <option key={`${block.id}-${index}`} value={String(index)}>{index + 1}. {'title' in block && block.title ? block.title : block.type}</option>)}</select></label><p className="text-xs text-muted-foreground">Edit the sample data for the selected visual, then add it to this lesson level.</p><Textarea className="min-h-36 font-mono text-xs" value={visualDataJson} onChange={(event) => setVisualDataJson(event.target.value)} aria-label="Visual data JSON" spellCheck={false} /><Button variant="outline" onClick={insertSelectedVisual} disabled={!parsedEditContent}>Add selected visual</Button></div>
        <div className="grid gap-3 md:grid-cols-2"><label className="space-y-1 text-sm"><span>Grid row letters</span><Input value={gridRows} onChange={(event) => setGridRows(event.target.value)} aria-label="Grid row letters" /></label><label className="space-y-1 text-sm"><span>Grid column numbers or labels</span><Input value={gridColumns} onChange={(event) => setGridColumns(event.target.value)} aria-label="Grid column numbers or labels" /></label></div>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={insertReferenceGrid} disabled={!parsedEditContent}>Add letter-and-number grid to this level</Button><Button onClick={() => void saveDraft()} disabled={busy || !parsedEditContent}>Save draft</Button><Button variant="outline" onClick={() => { setEditing(false); setEditJson(JSON.stringify(row.lesson_content, null, 2)); setActionError(''); }}>Cancel</Button></div>
        <Textarea value={editJson} onChange={(event) => setEditJson(event.target.value)} aria-label="Edit lesson JSON" className="min-h-[420px] font-mono text-xs" spellCheck={false} />
      </>)}
      {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}{actionMessage && <p role="status" className="text-sm text-emerald-700">{actionMessage}</p>}
      {!editing && row.status === 'draft' && hasPermission('content.write') && <Button variant="outline" onClick={() => void validateDraft()} disabled={busy}>Run lesson checks and mark ready</Button>}
      {row.status === 'validated' && hasPermission('content.publish') && <Button onClick={() => void publishDraft()} disabled={busy}>Publish lesson</Button>}
    </CardContent></Card>}
    <Card><CardHeader><CardTitle>{current.title}</CardTitle></CardHeader><CardContent><div className="min-h-[600px]"><LessonV2Player topicId={row.topic_id} subjectId={topic.curriculum_subject_id} topicName={topic.name} lesson={playerLesson(current)} readOnly /></div></CardContent></Card>
  </div>;
}

export default StagingLessonWorkflowPage;
