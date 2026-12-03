import fs from 'node:fs';

const fixtures = [
  'src/features/explanations/fixtures/decimal-addition-12-35-plus-2-v3.chatgpt.json',
  'src/features/explanations/fixtures/percentage-25-of-80-v3.chatgpt.json',
  'src/features/explanations/fixtures/proportion-3-to-12-5-v3.chatgpt.json',
  'src/features/explanations/fixtures/fraction-addition-3-4-plus-1-2.chatgpt.json',
].map(path => JSON.parse(fs.readFileSync(path, 'utf8')));

const sqlText = value => `'${String(value ?? '').replaceAll("'", "''")}'`;
const sqlJson = value => `$fixture$${JSON.stringify(value)}$fixture$::jsonb`;
const args = (artifact, signature) => {
  const m = artifact.metadata;
  return [
    sqlJson(artifact), sqlText(signature), sqlText(m.countryCode), sqlText(m.curriculum),
    sqlText(m.curriculumVersion), sqlText(m.schoolLevel), sqlText(m.language),
    sqlText(m.objectiveId ?? ''), sqlText(m.learningObjective), sqlText(m.teachingMethod),
    sqlText(m.mathematicalConvention), sqlText(m.difficultyBand), sqlText(artifact.schemaVersion),
  ].join(',');
};

for (const artifact of fixtures) {
  const m = artifact.metadata;
  const objective = m.objectiveId;
  if (!objective) throw new Error(`Fixture ${artifact.artifactId} has no objective ID`);
  console.log(`INSERT INTO public.objectives(id,id_new) VALUES (${sqlText(objective)},${sqlText(objective)}::uuid) ON CONFLICT (id) DO NOTHING;`);
  if (artifact.schemaVersion === 'stuwy.unified-teaching.v3') {
    const signature = `numeric-v3:${artifact.canonicalExample.operation}:${artifact.canonicalExample.values.join('|')}`;
    console.log(`SELECT public.validate_unified_numeric_teaching_library_row(${args(artifact, signature)});`);
    const invalid = structuredClone(artifact);
    invalid.canonicalExample.result = invalid.canonicalExample.result === '21' ? '22' : '21';
    console.log(`DO $test$ BEGIN PERFORM public.validate_unified_numeric_teaching_library_row(${args(invalid, signature)}); RAISE EXCEPTION 'inaccurate numeric result was accepted' USING ERRCODE='P0001'; EXCEPTION WHEN check_violation THEN NULL; END $test$;`);
    const leaking = structuredClone(artifact);
    leaking.events.find(event => event.eventRef === 'number:checkpoint').explanation += ` La réponse est ${leaking.canonicalExample.result}.`;
    console.log(`DO $test$ BEGIN PERFORM public.validate_unified_numeric_teaching_library_row(${args(leaking, signature)}); RAISE EXCEPTION 'checkpoint answer leak was accepted' USING ERRCODE='P0001'; EXCEPTION WHEN check_violation THEN NULL; END $test$;`);
  } else if (artifact.schemaVersion === 'stuwy.unified-teaching.v2') {
    const signature = `fraction-v2:${artifact.canonicalExample.expression.replace(/\s/g, '').toLowerCase()}`;
    console.log(`SELECT public.validate_unified_fraction_teaching_library_row(${args(artifact, signature)});`);
  }
}
console.log("SELECT 'v2/v3 numeric teaching artifacts PostgreSQL acceptance passed' AS result;");
