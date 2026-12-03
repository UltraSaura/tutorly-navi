import fs from 'node:fs';

const fixtures = [
  'src/features/explanations/fixtures/decimal-addition-12-35-plus-2-v3.chatgpt.json',
  'src/features/explanations/fixtures/percentage-25-of-80-v3.chatgpt.json',
  'src/features/explanations/fixtures/proportion-3-to-12-5-v3.chatgpt.json',
  'src/features/explanations/fixtures/fraction-addition-3-4-plus-1-2.chatgpt.json',
  'src/features/explanations/fixtures/fraction-subtraction-3-4-minus-1-4-v4.chatgpt.json',
].map(path => JSON.parse(fs.readFileSync(path, 'utf8')));

const sqlText = value => `'${String(value ?? '').replaceAll("'", "''")}'`;
const sqlJson = value => `$fixture$${JSON.stringify(value)}$fixture$::jsonb`;
const args = (artifact, signature, overrides = {}) => {
  const m = artifact.metadata;
  return [
    sqlJson(artifact), sqlText(signature), sqlText(overrides.countryCode ?? m.countryCode), sqlText(m.curriculum),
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
  } else if (artifact.schemaVersion === 'stuwy.unified-teaching.v4') {
    const signature = `fraction-v4:${artifact.canonicalExample.operation}:${artifact.canonicalExample.values.join('|')}`;
    const validate = (value, overrides) => `public.validate_unified_advanced_fraction_teaching_library_row(${args(value, signature, overrides)})`;
    console.log(`SELECT ${validate(artifact)};`);
    const invalidMath = structuredClone(artifact);
    invalidMath.canonicalExample.result = '2/4';
    console.log(`DO $test$ BEGIN PERFORM ${validate(invalidMath)}; RAISE EXCEPTION 'inaccurate v4 fraction result was accepted' USING ERRCODE='P0001'; EXCEPTION WHEN check_violation THEN NULL; END $test$;`);
    const answerLeak = structuredClone(artifact);
    answerLeak.events.find(event => event.eventRef === 'fraction:advanced:checkpoint').explanation += ' La réponse est 1/2.';
    console.log(`DO $test$ BEGIN PERFORM ${validate(answerLeak)}; RAISE EXCEPTION 'v4 checkpoint answer leak was accepted' USING ERRCODE='P0001'; EXCEPTION WHEN check_violation THEN NULL; END $test$;`);
    const duplicateRef = structuredClone(artifact);
    duplicateRef.events[3].eventRef = duplicateRef.events[2].eventRef;
    console.log(`DO $test$ BEGIN PERFORM ${validate(duplicateRef)}; RAISE EXCEPTION 'duplicate v4 event reference was accepted' USING ERRCODE='P0001'; EXCEPTION WHEN check_violation THEN NULL; END $test$;`);
    console.log(`DO $test$ BEGIN PERFORM ${validate(artifact,{countryCode:'xx'})}; RAISE EXCEPTION 'mismatched v4 row metadata was accepted' USING ERRCODE='P0001'; EXCEPTION WHEN check_violation THEN NULL; END $test$;`);
    const numberLine = structuredClone(artifact);
    numberLine.canonicalExample = { operation:'number-line', expression:'Placer 4/2 sur la droite', values:[4,2], result:'2', expectedAnswer:'2' };
    numberLine.events.find(event => event.eventRef === 'fraction:advanced:checkpoint').question = 'Sur quelle graduation placer 4/2 ?';
    numberLine.events.find(event => event.eventRef === 'fraction:advanced:complete').explanation = '2 est la position de 4/2 sur la droite.';
    const numberLineSignature = 'fraction-v4:number-line:4|2';
    console.log(`SELECT public.validate_unified_advanced_fraction_teaching_library_row(${args(numberLine,numberLineSignature)});`);
  }
}
console.log("SELECT 'v2/v3/v4 teaching artifact PostgreSQL acceptance passed' AS result;");
