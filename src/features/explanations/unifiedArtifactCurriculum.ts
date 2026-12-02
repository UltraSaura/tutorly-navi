export type ArtifactApplicability = {
  schoolYear: string;
  status: string;
  validFrom: string;
  validUntil: string | null;
  editionStatus: string;
  editionSubjectId: string;
  subjectId: string;
  cycle: string;
  boUrl: string | null;
};

export type AuthoritativeArtifactContext = {
  countryCode: string | null;
  grade: string | null;
  topicCountryCode: string | null;
  topicGrade: string | null;
  topicSubjectId: string | null;
  objectiveSubjectId: string | null;
  objectiveId: string;
  objectiveLevel: string;
  objectiveText: string;
  objectiveLinkedToTopic: boolean;
  subjectSlug: string;
  applicability: ArtifactApplicability[];
};

export type ResolvedUnifiedArtifactMetadata = {
  countryCode: string;
  curriculum: string;
  curriculumVersion: string;
  schoolLevel: string;
  language: 'fr' | 'en';
  mathematicalConvention: string;
  teachingMethod: string;
  difficultyBand: string;
  objectiveId: string;
  learningObjective: string;
};

export function currentSchoolYear(date: Date) {
  const start = date.getUTCMonth() >= 8 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
  return `${start}-${start + 1}`;
}

function normalizedGrade(value: string) {
  const normalized = value.trim().toLowerCase().replace(/ème|eme/g, 'e');
  const grades: Record<string, string> = {
    cp: 'CP', ce1: 'CE1', ce2: 'CE2', cm1: 'CM1', cm2: 'CM2',
    '6e': '6e', '5e': '5e', '4e': '4e', '3e': '3e', '2nde': '2nde', '1re': '1re', terminale: 'terminale',
  };
  return grades[normalized] ?? null;
}

export function classifyIntegerMultiplication(expression: string) {
  const match = expression.trim().match(/^(\d+)\s*(?:×|\*|[xX])\s*(\d+)$/);
  if (!match) return null;
  const left = Number(match[1]);
  const right = Number(match[2]);
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || !Number.isSafeInteger(left * right)) return null;
  const leftDigits = match[1].length;
  const rightDigits = match[2].length;
  const larger = Math.max(leftDigits, rightDigits);
  const smaller = Math.min(leftDigits, rightDigits);
  const digitLabel = (count: number) => ({ 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five' }[count] ?? String(count));
  return {
    operation: 'multiplication' as const,
    left,
    right,
    difficultyBand: `${digitLabel(larger)}-digit-by-${digitLabel(smaller)}-digit`,
  };
}

function officialBoVersion(value: string | null) {
  if (!value) return null;
  try {
    const tail = new URL(value).pathname.split('/').filter(Boolean).at(-1);
    return tail && /^MENE\d{7}[A-Z]$/i.test(tail) ? tail.toUpperCase() : null;
  } catch {
    return null;
  }
}

function normalizedCycle(value: string) {
  const match = value.trim().match(/^cycle\s+(\d+)$/i);
  return match ? `Cycle ${match[1]}` : null;
}

export function resolveAuthoritativeUnifiedArtifactMetadata(input: {
  authority: AuthoritativeArtifactContext;
  originalExpression: string;
  language: string;
  now?: Date;
}): { metadata: ResolvedUnifiedArtifactMetadata | null; reason: string | null } {
  const { authority } = input;
  const countryCode = authority.countryCode?.trim().toLowerCase();
  const grade = authority.grade ? normalizedGrade(authority.grade) : null;
  const topicGrade = authority.topicGrade ? normalizedGrade(authority.topicGrade) : null;
  const objectiveLevel = normalizedGrade(authority.objectiveLevel);
  const language = input.language.toLowerCase().startsWith('fr') ? 'fr' : input.language.toLowerCase().startsWith('en') ? 'en' : null;
  const task = classifyIntegerMultiplication(input.originalExpression);

  if (!task) return { metadata: null, reason: 'unsupported_task' };
  if (!countryCode || !grade || !language || !authority.objectiveId || !authority.objectiveText.trim()) {
    return { metadata: null, reason: 'incomplete_learner_or_objective_context' };
  }
  if (countryCode !== 'fr' || authority.topicCountryCode?.trim().toLowerCase() !== countryCode
    || topicGrade !== grade || objectiveLevel !== grade
    || !authority.objectiveLinkedToTopic
    || !authority.objectiveSubjectId
    || authority.objectiveSubjectId !== authority.topicSubjectId
    || !['mathematiques', 'math'].includes(authority.subjectSlug.toLowerCase())) {
    return { metadata: null, reason: 'objective_or_topic_not_compatible_with_learner' };
  }
  if (!/(multipli|produit)/i.test(authority.objectiveText)) {
    return { metadata: null, reason: 'objective_not_compatible_with_task' };
  }

  const today = (input.now ?? new Date()).toISOString().slice(0, 10);
  const schoolYear = currentSchoolYear(input.now ?? new Date());
  const current = authority.applicability.filter((row) => row.schoolYear === schoolYear
    && row.status === 'en_vigueur'
    && row.editionStatus === 'active'
    && row.editionSubjectId === row.subjectId
    && row.validFrom <= today
    && (!row.validUntil || row.validUntil > today));
  const editions = new Map(current.map((row) => [row.boUrl || '', row]));
  if (editions.size !== 1) return { metadata: null, reason: 'no_unique_current_curriculum_applicability' };
  const edition = [...editions.values()][0];
  const curriculum = normalizedCycle(edition.cycle);
  const curriculumVersion = officialBoVersion(edition.boUrl);
  if (!curriculum || !curriculumVersion) return { metadata: null, reason: 'official_curriculum_version_unavailable' };

  return {
    reason: null,
    metadata: {
      countryCode,
      curriculum,
      curriculumVersion,
      schoolLevel: grade,
      language,
      learningObjective: authority.objectiveText.trim(),
      objectiveId: authority.objectiveId,
      teachingMethod: 'place-value-column',
      mathematicalConvention: 'French written multiplication with place-value columns and carries',
      difficultyBand: task.difficultyBand,
    },
  };
}
