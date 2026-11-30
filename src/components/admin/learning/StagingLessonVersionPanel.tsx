import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { LessonV2Player } from '@/components/learning/LessonV2Player';
import {
  generateStagingDraft,
  saveDraftVersion,
  validateSavedDraft,
  publishValidatedDraft,
  assertExplicitStagingTopicId,
  classifyStagingTopic,
  getStoredStagingTopicKind,
  type LessonVersion,
} from '@/services/lessonVersionWorkflow';
import { buildCompleteLessonGenerationBrief, parseExternalLessonJson, validateExternalLessonImport, type ExternalLessonImport, type ExternalLessonTopicContext } from '@/services/externalLessonImport';
import { formatAdminGenerationError } from './generationErrorMapping';
import { useAdminAuth } from '@/hooks/useAdminAuth';

type TopicOption = { id: string; name: string; curriculum_level_code: string | null; curriculum_country_code?: string | null; curriculum_subject_id?: string | null };

export function formatStagingTopicLabel(topic: TopicOption): string {
  return `${topic.name} · ${topic.curriculum_level_code ?? '—'}`;
}

export function StagingLessonVersionPanel({ topics }: { topics: TopicOption[] }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { hasPermission } = useAdminAuth();
  const [topicId, setTopicId] = useState('');
  const [versions, setVersions] = useState<LessonVersion[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState<'fr' | 'en'>('fr');
  const [importText, setImportText] = useState('');
  const [objectiveIds, setObjectiveIds] = useState<string[]>([]);
  const [objectiveTexts, setObjectiveTexts] = useState<Record<string, string>>({});
  const [curriculumLoading, setCurriculumLoading] = useState(false);
  const [validatedImport, setValidatedImport] = useState<ExternalLessonImport | null>(null);
  const [validationMessages, setValidationMessages] = useState<string[]>([]);
  const [versionStatus, setVersionStatus] = useState<'all' | 'draft' | 'validated' | 'rejected' | 'published'>('all');
  const [versionLanguage, setVersionLanguage] = useState<'all' | 'fr' | 'en'>('all');
  const fetchSequence = useRef(0);

  const topicNames = useMemo(() => new Map(topics.map((topic) => [topic.id, topic])), [topics]);
  const topicKindOf = (id: string | null | undefined, lesson?: unknown) => getStoredStagingTopicKind(lesson) ?? classifyStagingTopic(id ? topicNames.get(id)?.name : undefined);
  const selectedKind = topicId ? topicKindOf(topicId) : null;
  const selectedTopic = topicId ? topicNames.get(topicId) : undefined;

  useEffect(() => {
    const request = fetchSequence.current + 1;
    fetchSequence.current = request;
    if (!topicId) { setObjectiveIds([]); setObjectiveTexts({}); setCurriculumLoading(false); return; }
    setCurriculumLoading(true); setObjectiveIds([]); setObjectiveTexts({}); setValidatedImport(null); setValidationMessages([]);
    void (async () => {
      const links = await supabase.from('topic_objective_links').select('objective_id,order_index').eq('topic_id', topicId).order('order_index');
      if (request !== fetchSequence.current) return;
    if (links.error) { setError(`Curriculum objectives could not be loaded: ${links.error.message}`); setCurriculumLoading(false); return; }
      const ids = (links.data ?? []).map((item) => item.objective_id);
      setObjectiveIds(ids);
      if (!ids.length) { setObjectiveTexts({}); setCurriculumLoading(false); return; }
      const objectives = await supabase.from('objectives').select('id,text').in('id', ids);
      if (request !== fetchSequence.current) return;
      if (objectives.error) setError(`Curriculum objective descriptions could not be loaded: ${objectives.error.message}`);
      else setObjectiveTexts(Object.fromEntries((objectives.data ?? []).map((item) => [item.id, item.text])));
      setCurriculumLoading(false);
    })();
  }, [topicId]);

  useEffect(() => {
    setValidatedImport(null);
    setValidationMessages([]);
  }, [language]);

  const refresh = async () => {
    const { data, error: queryError } = await supabase
      .from('topic_lesson_versions')
      .select('*')
      .order('created_at', { ascending: false });
    if (queryError) setError(queryError.message);
    else setVersions((data ?? []) as unknown as LessonVersion[]);
  };

  useEffect(() => { void refresh(); }, []);

  const run = async (action: string, fn: () => Promise<void>) => {
    setBusy(action); setError(null);
    try { await fn(); }
    catch (actionError) { const message = formatAdminGenerationError(actionError); setError(message); toast({ title: 'Staging workflow failed', description: message, variant: 'destructive' }); }
    finally { setBusy(null); }
  };

  const generate = () => run('generate', async () => {
    assertExplicitStagingTopicId(topicId);
    const topic = topicNames.get(topicId);
    if (!topic) throw new Error(`Topic ${topicId} is not in the loaded topic list.`);
    const existing = await supabase.from('topic_lesson_versions').select('id,status,language').eq('topic_id', topic.id).in('status', ['draft', 'validated']).limit(20);
    if (existing.error) throw new Error(`Duplicate draft check failed: ${existing.error.message}`);
    if ((existing.data ?? []).some((version) => (version.language ?? 'fr') === language)) throw new Error(`A ${language} staging lesson version already exists for ${topic.name}. Generation blocked to preserve draft history.`);
    if (!window.confirm(`Generate a staging draft for:\n${topic.name}\n${topic.id}\n\nThis calls the AI (up to 4 calls).`)) return;
    const generated = await generateStagingDraft(topicId, undefined, null);
    const saved = await saveDraftVersion(topicId, generated.lesson_content, generated.topic_id, null, generated.topicKind ?? classifyStagingTopic(topic.name), generated.validation as any);
    await refresh();
    navigate(`/admin/generated-lessons?version=${encodeURIComponent(saved.id)}`);
  });

  const validateExternal = () => run('validate-import', async () => {
    if (!selectedTopic) throw new Error('Choose a curriculum topic before importing.');
    if (curriculumLoading || !objectiveIds.length) throw new Error('Curriculum objectives are still loading or unavailable.');
    setValidationMessages([]); setValidatedImport(null);
    if (importText.length > 1_000_000) throw new Error('Import file is larger than the 1 MB safety limit.');
    const parsed = parseExternalLessonJson(importText);
    const context: ExternalLessonTopicContext = { id: selectedTopic.id, name: selectedTopic.name, countryCode: selectedTopic.curriculum_country_code ?? null, gradeCode: selectedTopic.curriculum_level_code, subjectId: selectedTopic.curriculum_subject_id ?? null, objectiveIds, objectiveTexts, requestedLanguage: language };
    const validation = validateExternalLessonImport(parsed, context, selectedKind ?? 'general');
    if (!validation.valid) { const messages = validation.issues.slice(0, 20).map((issue) => `${issue.path}: ${issue.message}`); setValidationMessages(messages); throw new Error(messages.join('\n')); }
    setValidatedImport(parsed);
  });

  const saveValidatedImport = () => run('save-import', async () => {
    if (!selectedTopic || !validatedImport) throw new Error('Validate an import and review its preview before saving.');
    const currentImport = parseExternalLessonJson(importText);
    const currentContext: ExternalLessonTopicContext = { id: selectedTopic.id, name: selectedTopic.name, countryCode: selectedTopic.curriculum_country_code ?? null, gradeCode: selectedTopic.curriculum_level_code, subjectId: selectedTopic.curriculum_subject_id ?? null, objectiveIds, objectiveTexts, requestedLanguage: language };
    const currentValidation = validateExternalLessonImport(currentImport, currentContext, selectedKind ?? 'general');
    if (!currentValidation.valid) throw new Error(currentValidation.issues.slice(0, 20).map((issue) => `${issue.path}: ${issue.message}`).join('\n'));
    const existing = await supabase.from('topic_lesson_versions').select('id,status,language').eq('topic_id', selectedTopic.id).in('status', ['draft', 'validated']).limit(20);
    if (existing.error) throw new Error(`Duplicate draft check failed: ${existing.error.message}`);
    if ((existing.data ?? []).some((version) => (version.language ?? 'fr') === currentImport.language)) throw new Error(`An active ${currentImport.language} lesson version already exists for ${selectedTopic.name}. Import blocked to preserve draft history.`);
    const saved = await saveDraftVersion(selectedTopic.id, currentImport.lesson_content, selectedTopic.id, null, selectedKind ?? 'general', undefined, currentImport.language);
    setImportText(''); setValidatedImport(null); await refresh(); navigate(`/admin/generated-lessons?version=${encodeURIComponent(saved.id)}`);
  });

  const brief = selectedTopic ? buildCompleteLessonGenerationBrief({ id: selectedTopic.id, name: selectedTopic.name, countryCode: selectedTopic.curriculum_country_code ?? null, gradeCode: selectedTopic.curriculum_level_code, subjectId: selectedTopic.curriculum_subject_id ?? null, objectiveIds, objectiveTexts }, language) : '';
  const visibleVersions = versions.filter((version) => (versionStatus === 'all' || version.status === versionStatus) && (versionLanguage === 'all' || (version.language ?? 'fr') === versionLanguage) && (!topicId || version.topic_id === topicId));

  const validate = (version: LessonVersion) => run(`validate:${version.id}`, async () => {
    await validateSavedDraft(version, topicKindOf(version.topic_id, version.lesson_content));
    await refresh();
  });

  const publish = (version: LessonVersion) => run(`publish:${version.id}`, async () => {
    if (version.status !== 'validated') throw new Error('Only a validated draft can be published.');
    if (!window.confirm('Publish this validated lesson version to the selected topic? This updates the topic for learners.')) return;
    await publishValidatedDraft(version.id, version.topic_id, version.lesson_content, true, topicKindOf(version.topic_id, version.lesson_content));
    await refresh();
  });

  return <Card data-testid="staging-lesson-version-workflow">
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><CardTitle>Staging lesson versions</CardTitle><p className="mt-1 text-sm text-muted-foreground">Generates one provider result, saves a separate draft, and never overwrites topic content.</p></div>
        <Badge variant="outline">STAGING ONLY</Badge>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={topicId} onValueChange={setTopicId}>
          <SelectTrigger className="w-[300px]"><SelectValue placeholder="Choose a topic" /></SelectTrigger>
          <SelectContent>{topics.map((topic) => <SelectItem key={topic.id} value={topic.id}>{formatStagingTopicLabel(topic)}</SelectItem>)}</SelectContent>
        </Select>
        <Button onClick={generate} disabled={busy !== null || !topicId} data-testid="generate-draft">{busy === 'generate' ? 'Generating…' : 'Generate draft'}</Button>
        <Button variant="outline" onClick={() => void navigator.clipboard?.writeText(brief)} disabled={!brief || !objectiveIds.length || curriculumLoading}>Copy ChatGPT brief</Button>
        {selectedKind && selectedKind !== 'geometry'
          ? <Button variant="outline" disabled title="The geometry draft preview only applies to geometry topics." data-testid="preview-geometry-draft-disabled">Preview geometry draft (geometry topics only)</Button>
          : <Button asChild variant="outline"><Link to="/admin/generated-lessons?draft=geometry">Preview geometry draft</Link></Button>}
      </div>
      <div className="grid gap-3 rounded border p-4" data-testid="external-lesson-import">
        <div><p className="font-semibold">External ChatGPT JSON import</p><p className="text-xs text-muted-foreground">Paste the JSON returned by ChatGPT or choose a .json file. Validation happens before any database insert.</p></div>
        <div className="flex flex-wrap items-center gap-2"><label className="text-sm" htmlFor="lesson-language">Language</label><select id="lesson-language" className="rounded-md border bg-background px-2 py-1 text-sm" value={language} onChange={(event) => setLanguage(event.target.value as 'fr' | 'en')}><option value="fr">Français</option><option value="en">English</option></select><input aria-label="Lesson JSON file" type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void file.text().then((text) => { setImportText(text); setValidatedImport(null); setValidationMessages([]); }); }} /></div>
        <textarea className="min-h-40 w-full rounded-md border bg-background p-3 font-mono text-xs" value={importText} onChange={(event) => { setImportText(event.target.value); setValidatedImport(null); setValidationMessages([]); }} placeholder={'{"schema":"stuwy.external-lesson.v1", ...}'} />
        <div className="flex flex-wrap gap-2">{hasPermission('content.write') && <Button onClick={validateExternal} disabled={busy !== null || !topicId || !importText.trim() || !objectiveIds.length || curriculumLoading} data-testid="validate-external-lesson">{busy === 'validate-import' ? 'Validating…' : 'Validate JSON'}</Button>}{hasPermission('content.write') && <Button onClick={saveValidatedImport} disabled={busy !== null || !validatedImport} data-testid="save-external-lesson">{busy === 'save-import' ? 'Saving…' : 'Save as new draft'}</Button>}</div>
        {curriculumLoading && <p className="text-xs text-muted-foreground">Loading linked curriculum objectives…</p>}
        {!curriculumLoading && !objectiveIds.length && topicId && <p className="text-xs text-destructive">No linked curriculum objectives were found for this topic; import is disabled.</p>}
        {validationMessages.length > 0 && <div role="alert" className="space-y-1 rounded border border-destructive p-3 text-xs text-destructive">{validationMessages.map((message) => <p key={message}>{message}</p>)}</div>}
      </div>
      {validatedImport && <Card data-testid="external-lesson-preview"><CardHeader><CardTitle>Preview before saving — read only</CardTitle><p className="text-xs text-muted-foreground">No points, progress, mastery or learning evidence are recorded in this preview.</p></CardHeader><CardContent className="space-y-6">{(validatedImport.lesson_content as { levels: Array<{ id: string; level_number: number; title: string; lesson: Record<string, unknown> }> }).levels.map((level) => <section key={level.id} className="space-y-2"><h3 className="text-lg font-semibold">Niveau {level.level_number}: {level.title}</h3><LessonV2Player topicId={`preview-${selectedTopic?.id ?? 'lesson'}-${level.id}`} topicName={level.title} lesson={{ version: '2.0', ...level.lesson } as never} readOnly /></section>)}</CardContent></Card>}
      <p className="text-xs text-muted-foreground" data-testid="selected-topic">
        Selected: {topicId ? `${topicNames.get(topicId)?.name ?? '?'} · ${topicId}` : 'none'}
      </p>
      <div className="flex flex-wrap gap-2"><select aria-label="Version status filter" className="rounded-md border bg-background px-2 py-1 text-sm" value={versionStatus} onChange={(event) => setVersionStatus(event.target.value as typeof versionStatus)}><option value="all">All statuses</option><option value="draft">Draft</option><option value="validated">Validated</option><option value="rejected">Rejected</option><option value="published">Published</option></select><select aria-label="Version language filter" className="rounded-md border bg-background px-2 py-1 text-sm" value={versionLanguage} onChange={(event) => setVersionLanguage(event.target.value as typeof versionLanguage)}><option value="all">All languages</option><option value="fr">Français</option><option value="en">English</option></select></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="space-y-2" data-testid="lesson-version-list">
        {visibleVersions.length === 0 && <p className="text-sm text-muted-foreground">No saved staging versions match these filters.</p>}
        {visibleVersions.map((version) => <div key={version.id} className="flex flex-wrap items-center gap-2 rounded border p-3">
          <div className="min-w-0 flex-1"><p className="font-medium">{topicNames.get(version.topic_id)?.name ?? version.topic_id}</p><p className="text-xs text-muted-foreground">{version.id} · {new Date(version.created_at).toLocaleString()}</p></div>
          <Badge variant={version.status === 'published' ? 'default' : 'outline'}>{version.status} · {version.language ?? 'fr'}</Badge>
          <Button size="sm" variant="outline" onClick={() => navigate(`/admin/generated-lessons?version=${encodeURIComponent(version.id)}`)}>Preview draft</Button>
          {version.status === 'draft' && hasPermission('content.write') && <Button size="sm" variant="outline" onClick={() => validate(version)} disabled={busy !== null}>Validate draft</Button>}
          {version.status === 'validated' && hasPermission('content.publish') && <Button size="sm" onClick={() => publish(version)} disabled={busy !== null}>Publish draft</Button>}
        </div>)}
      </div>
    </CardContent>
  </Card>;
}
