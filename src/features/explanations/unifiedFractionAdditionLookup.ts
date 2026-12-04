export type FractionAdditionLookupInput = {
  left: { numerator: number; denominator: number };
  right: { numerator: number; denominator: number };
  targetDenominator: number;
};

export type FractionAdditionLookupMetadata = {
  countryCode: string;
  curriculum: string;
  curriculumVersion: string;
  schoolLevel: string;
  language: string;
  objectiveId: string;
  learningObjective: string;
  teachingMethod: string;
  mathematicalConvention: string;
  difficultyBand: string;
};

type FractionAdditionArtifactShape = {
  schemaVersion?: unknown;
  authoredWith?: unknown;
  artifactId?: unknown;
  metadata?: unknown;
  canonicalExample?: unknown;
  events?: unknown;
};
type FractionCanonicalShape = {
  operation?: unknown;
  expression?: unknown;
  left?: { numerator?: unknown; denominator?: unknown } | null;
  right?: { numerator?: unknown; denominator?: unknown } | null;
  targetDenominator?: unknown;
};

export function parseFractionAdditionLookup(expression: string): FractionAdditionLookupInput | null {
  const match = expression.trim().match(/^(\d+)\s*\/\s*(\d+)\s*\+\s*(\d+)\s*\/\s*(\d+)$/);
  if (!match) return null;
  const [ln, ld, rn, rd] = match.slice(1).map(Number);
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : Math.abs(a);
  const targetDenominator = ld * rd / gcd(ld, rd);
  if (![ln, ld, rn, rd, targetDenominator].every(Number.isSafeInteger) || ln < 0 || rn < 0 || ld < 1 || rd < 1
    || ln > ld || rn > rd || targetDenominator > 12) return null;
  return { left: { numerator: ln, denominator: ld }, right: { numerator: rn, denominator: rd }, targetDenominator };
}

export function reducedFractionAdditionResult(input: FractionAdditionLookupInput) {
  const numerator = input.left.numerator * (input.targetDenominator / input.left.denominator)
    + input.right.numerator * (input.targetDenominator / input.right.denominator);
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : Math.abs(a);
  const divisor = gcd(numerator, input.targetDenominator) || 1;
  return { numerator: numerator / divisor, denominator: input.targetDenominator / divisor };
}

export function fractionAdditionArtifactMatchesLookup(
  row: Record<string, unknown>,
  metadata: FractionAdditionLookupMetadata,
  original: FractionAdditionLookupInput,
): boolean {
  const artifact = row.artifact as FractionAdditionArtifactShape | null;
  const canonical = artifact?.canonicalExample as FractionCanonicalShape | null;
  if (row.artifact_kind !== 'unified_teaching' || row.validation_status !== 'approved'
    || row.artifact_schema_version !== 'stuwy.unified-teaching.v2' || artifact?.schemaVersion !== row.artifact_schema_version
    || artifact?.authoredWith !== 'ChatGPT' || typeof artifact?.artifactId !== 'string' || !artifact.artifactId.trim()
    || !canonical || canonical.operation !== 'fraction-addition') return false;
  const input = { left: canonical.left, right: canonical.right, targetDenominator: canonical.targetDenominator } as FractionAdditionLookupInput;
  if (![input.left?.numerator, input.left?.denominator, input.right?.numerator, input.right?.denominator, input.targetDenominator].every(Number.isSafeInteger)
    || input.left.numerator < 0 || input.right.numerator < 0 || input.left.denominator < 1 || input.right.denominator < 1
    || input.left.numerator > input.left.denominator || input.right.numerator > input.right.denominator
    || input.targetDenominator < 1 || input.targetDenominator > 12
    || input.targetDenominator % input.left.denominator !== 0 || input.targetDenominator % input.right.denominator !== 0) return false;
  const expression = `${input.left.numerator}/${input.left.denominator} + ${input.right.numerator}/${input.right.denominator}`;
  if (canonical.expression !== expression || row.example_signature !== `fraction-v2:${expression.replace(/\s/g, '').toLowerCase()}`) return false;
  const rowMetadata = {
    countryCode: row.country_code, curriculum: row.curriculum_key, curriculumVersion: row.curriculum_version,
    schoolLevel: row.grade_level, language: row.language, objectiveId: row.learning_objective_id,
    learningObjective: row.learning_objective, teachingMethod: row.teaching_method,
    mathematicalConvention: row.mathematical_convention, difficultyBand: row.difficulty_band,
  };
  const artifactMetadata = artifact.metadata as Record<string, unknown> | null;
  if (!artifactMetadata
    || Object.entries(metadata).some(([key, value]) => rowMetadata[key as keyof typeof rowMetadata] !== value)
    || Object.entries(rowMetadata).some(([key, value]) => artifactMetadata[key] !== value)
    || row.teaching_method !== 'fraction-bar-equivalence'
    || row.mathematical_convention !== 'French fraction bars with equal partitions and equivalent fractions'
    || !row.difficulty_band) return false;
  const candidateResult = reducedFractionAdditionResult(input), originalResult = reducedFractionAdditionResult(original);
  if (candidateResult.numerator * originalResult.denominator === originalResult.numerator * candidateResult.denominator) return false;
  const refs = ['fraction:intro', 'fraction:equivalence', 'fraction:addition', 'fraction:complete'];
  const events = artifact.events;
  if (!Array.isArray(events)) return false;
  return Array.isArray(events) && events.length === refs.length
    && events.every((value: unknown, index: number) => {
      if (!value || typeof value !== 'object') return false;
      const event = value as Record<string, unknown>;
      return event.eventRef === refs[index] && typeof event.explanation === 'string' && Boolean(event.explanation.trim());
    })
    && typeof (events[1] as Record<string, unknown>).question === 'string' && Boolean(((events[1] as Record<string, unknown>).question as string).trim())
    && typeof (events[2] as Record<string, unknown>).question === 'string' && Boolean(((events[2] as Record<string, unknown>).question as string).trim());
}
