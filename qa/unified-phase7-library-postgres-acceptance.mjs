import fs from 'node:fs';

const paths = fs.readdirSync('src/features/explanations/fixtures/phase7')
  .filter(name => name.endsWith('.json'))
  .sort()
  .map(name => `src/features/explanations/fixtures/phase7/${name}`);
const artifacts = paths.map(path => JSON.parse(fs.readFileSync(path, 'utf8')));
const quote = value => `'${String(value).replaceAll("'", "''")}'`;
const json = value => `${quote(JSON.stringify(value))}::jsonb`;
const userId = '77777777-7777-4777-8777-777777777777';

console.log('\\set ON_ERROR_STOP on');
console.log(`INSERT INTO public.users(id) VALUES (${quote(userId)}::uuid) ON CONFLICT DO NOTHING;`);
for (const artifact of artifacts) {
  const { metadata, canonicalExample } = artifact;
  const objectiveId = metadata.objectiveId;
  console.log(`INSERT INTO public.objectives(id,id_new) VALUES (${quote(objectiveId)},${quote(objectiveId)}::uuid) ON CONFLICT (id) DO NOTHING;`);
}
console.log(`SET ROLE authenticated; SET request.jwt.claim.sub=${quote(userId)}; SET request.jwt.claims=${quote(JSON.stringify({sub:userId,role:'authenticated'}))}; SET test.permissions='content.read,content.write';`);

for (const artifact of artifacts) {
  const { metadata, canonicalExample } = artifact;
  const signature = `phase7-v5:${canonicalExample.family}:${canonicalExample.expression.trim().replace(/\s+/g,'').toLowerCase()}`;
  const objectiveId = metadata.objectiveId;
  console.log(`INSERT INTO public.pedagogical_example_library(example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,difficulty_band,mathematical_convention,artifact_schema_version,artifact_kind,artifact,validation_status) VALUES (${[signature,canonicalExample.family,metadata.teachingMethod,metadata.countryCode,metadata.curriculum,metadata.curriculumVersion,metadata.schoolLevel,metadata.language,objectiveId,metadata.learningObjective,metadata.difficultyBand,metadata.mathematicalConvention,artifact.schemaVersion,'unified_teaching'].map(quote).join(',')},${json(artifact)},'technical_validated');`);
}

const first = artifacts[0];
const firstSignature = `phase7-v5:${first.canonicalExample.family}:${first.canonicalExample.expression.trim().replace(/\s+/g,'').toLowerCase()}`;
const changed = structuredClone(first);
changed.canonicalExample.family = 'equations';
const invalidValues = [firstSignature, 'equations', first.metadata.teachingMethod, first.metadata.countryCode, first.metadata.curriculum, first.metadata.curriculumVersion, first.metadata.schoolLevel, first.metadata.language, first.metadata.objectiveId, first.metadata.learningObjective, first.metadata.difficultyBand, first.metadata.mathematicalConvention, first.schemaVersion];
const invalidColumns = 'example_signature,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,difficulty_band,mathematical_convention,artifact_schema_version,artifact_kind,artifact,validation_status';
const invalidInsert = `INSERT INTO public.pedagogical_example_library(${invalidColumns}) VALUES (${[...invalidValues.map(quote),quote('unified_teaching'),json(changed),quote('technical_validated')].join(',')});`;
console.log(`DO $test$ BEGIN ${invalidInsert} RAISE EXCEPTION 'mismatched Phase 7 family was accepted' USING ERRCODE='P0001'; EXCEPTION WHEN check_violation THEN NULL; END $test$;`);
console.log(`SET test.permissions='content.read,content.write'; DO $test$ BEGIN UPDATE public.pedagogical_example_library SET validation_status='approved',pedagogical_approved_at=now(),pedagogical_approved_by=auth.uid() WHERE example_signature=${quote(firstSignature)}; RAISE EXCEPTION 'unauthorized approval succeeded' USING ERRCODE='P0001'; EXCEPTION WHEN insufficient_privilege THEN NULL; END $test$;`);
console.log(`SET test.permissions='content.read,content.publish'; UPDATE public.pedagogical_example_library SET validation_status='approved',pedagogical_approved_at=now(),pedagogical_approved_by=auth.uid() WHERE example_signature=${quote(firstSignature)};`);
console.log(`DO $test$ BEGIN IF NOT EXISTS (SELECT 1 FROM public.pedagogical_example_library WHERE example_signature=${quote(firstSignature)} AND validation_status='approved' AND pedagogical_approved_by=auth.uid()) THEN RAISE EXCEPTION 'authorized approval was not stored'; END IF; END $test$;`);
console.log(`SET test.permissions='content.read,content.write'; UPDATE public.pedagogical_example_library SET artifact=jsonb_set(artifact,'{events,0,explanation}',to_jsonb((artifact#>>'{events,0,explanation}')||' Vérification éditoriale.')),validation_status='technical_validated' WHERE example_signature=${quote(firstSignature)};`);
console.log(`DO $test$ BEGIN IF NOT EXISTS (SELECT 1 FROM public.pedagogical_example_library WHERE example_signature=${quote(firstSignature)} AND validation_status='technical_validated' AND pedagogical_approved_at IS NULL AND pedagogical_approved_by IS NULL) THEN RAISE EXCEPTION 'editing did not invalidate approval'; END IF; END $test$;`);
console.log(`SET test.permissions=''; SELECT CASE WHEN count(*)=0 THEN 'student role cannot read administrator library rows' ELSE 'RLS FAILURE' END FROM public.pedagogical_example_library;`);
console.log("SELECT 'Phase 7 v5 PostgreSQL lifecycle acceptance passed' AS result;");
