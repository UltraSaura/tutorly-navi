import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { PageMeta } from '@/components/seo/PageMeta';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { validateReusableArtifact } from '@/services/reusableExampleLibrary';
import type { GroupedRetryPractice } from '@/types/chat';
import type { OperationType } from '@/utils/operationTypeDetector';

type ExampleRow = {
  id: string;
  example_signature: string;
  exercise_family: string;
  teaching_method: string;
  country_code: string;
  curriculum_key: string;
  grade_level: string;
  language: string;
  difficulty_band: string;
  artifact: GroupedRetryPractice;
  validation_status: string;
  quality_score: number;
  usage_count: number;
  pedagogical_approved_at: string | null;
};

export default function ReusableExampleLibraryPage() {
  const { hasPermission } = useAdminAuth();
  const { user } = useAuth();
  const [rows, setRows] = useState<ExampleRow[]>([]);
  const [status, setStatus] = useState('all');
  const [language, setLanguage] = useState('all');
  const [grade, setGrade] = useState('');
  const [family, setFamily] = useState('');
  const [country, setCountry] = useState('');
  const [curriculum, setCurriculum] = useState('');
  const [method, setMethod] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editJson, setEditJson] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [libraryState, setLibraryState] = useState<'loading' | 'ready' | 'not_activated' | 'error'>('loading');

  const refresh = async () => {
    setError(null);
    setLibraryState('loading');
    // The table is intentionally absent from generated client types until its migration is authorized.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const query = (supabase as any).from('pedagogical_example_library').select('*').order('updated_at', { ascending: false });
    const { data, error: queryError } = await query;
    if (queryError) {
      const message = String(queryError.message ?? '');
      const missingRelation = queryError.code === '42P01' || queryError.code === 'PGRST205' || /relation .*does not exist|could not find the table/i.test(message);
      setLibraryState(missingRelation ? 'not_activated' : 'error');
      setError(message);
    } else {
      setRows((data ?? []) as ExampleRow[]);
      setLibraryState('ready');
    }
  };

  useEffect(() => { void refresh(); }, []);

  const filtered = useMemo(() => rows.filter((row) =>
    (status === 'all' || row.validation_status === status)
    && (language === 'all' || row.language === language)
    && (!grade || row.grade_level.toLowerCase().includes(grade.toLowerCase()))
    && (!family || row.exercise_family.toLowerCase().includes(family.toLowerCase()))
    && (!country || row.country_code.toLowerCase().includes(country.toLowerCase()))
    && (!curriculum || row.curriculum_key.toLowerCase().includes(curriculum.toLowerCase()))
    && (!method || row.teaching_method.toLowerCase().includes(method.toLowerCase()))
    && (!difficulty || row.difficulty_band.toLowerCase().includes(difficulty.toLowerCase()))
  ), [country, curriculum, difficulty, family, grade, language, method, rows, status]);

  const updateStatus = async (id: string, nextStatus: string) => {
    setError(null);
    const approval = nextStatus === 'approved';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: updateError } = await (supabase as any).from('pedagogical_example_library').update({
      validation_status: nextStatus,
      pedagogical_approved_at: approval ? new Date().toISOString() : null,
      pedagogical_approved_by: approval ? user?.id ?? null : null,
    }).eq('id', id);
    if (updateError) setError(updateError.message);
    else await refresh();
  };

  const beginEdit = (row: ExampleRow) => {
    setEditingId(row.id);
    setEditJson(JSON.stringify(row.artifact, null, 2));
    setError(null);
  };

  const saveEdit = async (row: ExampleRow) => {
    setError(null);
    let artifact: GroupedRetryPractice;
    try { artifact = JSON.parse(editJson) as GroupedRetryPractice; }
    catch { setError('The teaching artifact is not valid JSON.'); return; }
    const validation = validateReusableArtifact(artifact, {
      sourceSignature: null,
      exerciseFamily: row.exercise_family as OperationType,
      gradeLevel: row.grade_level,
      countryCode: row.country_code,
      curriculumKey: row.curriculum_key,
      language: row.language as 'en' | 'fr',
      difficultyBand: row.difficulty_band,
      teachingMethod: row.teaching_method,
    });
    if (!validation.valid || !validation.sanitized || !validation.exampleSignature) {
      setError(`The edited example failed technical validation: ${validation.reason || 'invalid artifact'}`);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: saveError } = await (supabase as any).from('pedagogical_example_library').update({
      artifact: validation.sanitized,
      example_signature: validation.exampleSignature,
      validation_status: 'technical_validated',
      pedagogical_approved_at: null,
      pedagogical_approved_by: null,
    }).eq('id', row.id);
    if (saveError) setError(saveError.message);
    else { setEditingId(null); setEditJson(''); await refresh(); }
  };

  return <div className="space-y-6">
    <PageMeta title="Reusable pedagogical examples" description="Review reusable, privacy-safe Stuwy teaching examples." />
    <div><h1 className="text-3xl font-bold">Reusable pedagogical examples</h1><p className="text-muted-foreground">Technical validation and human approval are separate. Original homework is never stored in this library.</p></div>
    <Card><CardHeader><CardTitle>Filters</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-4">
      <select aria-label="Validation status" value={status} onChange={(event) => setStatus(event.target.value)} className="rounded border bg-background px-3 py-2"><option value="all">All statuses</option><option value="technical_validated">Technically validated</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="inactive">Inactive</option></select>
      <select aria-label="Language" value={language} onChange={(event) => setLanguage(event.target.value)} className="rounded border bg-background px-3 py-2"><option value="all">All languages</option><option value="fr">French</option><option value="en">English</option></select>
      <Input aria-label="Grade" value={grade} onChange={(event) => setGrade(event.target.value)} placeholder="Grade" />
      <Input aria-label="Exercise family" value={family} onChange={(event) => setFamily(event.target.value)} placeholder="Exercise family" />
      <Input aria-label="Country" value={country} onChange={(event) => setCountry(event.target.value)} placeholder="Country" />
      <Input aria-label="Curriculum" value={curriculum} onChange={(event) => setCurriculum(event.target.value)} placeholder="Curriculum" />
      <Input aria-label="Teaching method" value={method} onChange={(event) => setMethod(event.target.value)} placeholder="Teaching method" />
      <Input aria-label="Difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)} placeholder="Difficulty" />
    </CardContent></Card>
    {libraryState === 'not_activated' && <Card><CardContent className="space-y-2 p-4"><Badge variant="outline">Library not activated</Badge><p className="text-sm">The reusable-example migration is not active in this environment. No generation is attempted until the reviewed migration is authorized and applied.</p></CardContent></Card>}
    {libraryState === 'error' && <p role="alert" className="rounded border border-destructive p-3 text-destructive">The reusable-example library could not be read. Check the database connection and content-review permissions. {error}</p>}
    {libraryState === 'ready' && <p className="text-sm text-muted-foreground">{rows.length} stored example{rows.length === 1 ? '' : 's'}; {filtered.length} match the current filters.</p>}
    <div className="space-y-3">{filtered.map((row) => <Card key={row.id}><CardContent className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{row.artifact?.similarProblem || row.example_signature}</p><p className="text-sm text-muted-foreground">{row.artifact?.concept || '—'}</p></div><Badge>{row.validation_status}</Badge></div>
      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground"><span>{row.exercise_family}</span><span>{row.grade_level}</span><span>{row.language}</span><span>{row.curriculum_key}</span><span>Used {row.usage_count}</span></div>
      <div className="text-xs text-muted-foreground">{row.country_code} · {row.teaching_method} · {row.difficulty_band}{row.pedagogical_approved_at ? ` · Approved ${new Date(row.pedagogical_approved_at).toLocaleDateString()}` : ''}</div>
      <details className="rounded border p-3"><summary className="cursor-pointer text-sm font-medium">Preview complete teaching artifact</summary><div className="mt-3 space-y-3 text-sm"><p>{row.artifact?.concept}</p>{row.artifact?.animationSteps?.map((step, index) => <div key={`${row.id}-step-${index}`} className="rounded bg-muted/40 p-2"><p className="font-medium">{step.title} · {step.equation}</p><p>{step.explanation}</p></div>)}{row.artifact?.understandingCheck && <div className="rounded bg-muted/40 p-2"><p className="font-medium">{row.artifact.understandingCheck.question}</p><p>{row.artifact.understandingCheck.choices.join(' · ')}</p></div>}</div></details>
      {hasPermission('content.write') && <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => editingId === row.id ? (setEditingId(null), setEditJson('')) : beginEdit(row)}>{editingId === row.id ? 'Cancel edit' : 'Edit artifact'}</Button><Button size="sm" variant="outline" onClick={() => updateStatus(row.id, 'rejected')}>Reject</Button><Button size="sm" variant="outline" onClick={() => updateStatus(row.id, 'inactive')}>Deactivate</Button>{hasPermission('content.publish') && <Button size="sm" onClick={() => updateStatus(row.id, 'approved')} disabled={row.validation_status === 'approved' || !row.artifact}>Approve pedagogy</Button>}</div>}
      {editingId === row.id && hasPermission('content.write') && <div className="space-y-2"><Textarea aria-label={`Edit artifact ${row.artifact?.similarProblem || row.example_signature}`} className="min-h-72 font-mono text-xs" value={editJson} onChange={(event) => setEditJson(event.target.value)} /><Button size="sm" onClick={() => void saveEdit(row)}>Validate and save; clear prior approval</Button></div>}
    </CardContent></Card>)}</div>
    {libraryState === 'ready' && !filtered.length && <p className="rounded border border-dashed p-6 text-center text-muted-foreground">{rows.length ? 'No reusable examples match these filters.' : 'The library is active but contains no saved examples yet.'}</p>}
  </div>;
}
