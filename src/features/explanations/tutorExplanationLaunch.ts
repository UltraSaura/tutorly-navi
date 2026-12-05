import { getUnifiedTutorRendererFallbackReasons, resolveUnifiedSimilarExample, UNIFIED_TUTOR_EXPLAIN_FLAG } from './unifiedTutorRouting';

export type TutorArithmeticLaunchInput = {
  homeworkExpression: string;
  learnerId?: string | null;
  countryCode?: string | null;
  grade?: string | null;
  language: string;
  subject?: string | null;
  hostname: string;
  isDev: boolean;
  flagEnabled?: boolean;
};

/** Shared launch policy used by the real simple and grouped Tutor callbacks. */
export function resolveTutorArithmeticLaunch(input: TutorArithmeticLaunchInput) {
  const similarExpression = resolveUnifiedSimilarExample(input.homeworkExpression, '');
  const fallbackReasons = getUnifiedTutorRendererFallbackReasons({
    flagEnabled: input.flagEnabled ?? UNIFIED_TUTOR_EXPLAIN_FLAG,
    hostname: input.hostname,
    isDev: input.isDev,
    language: input.language,
    safeExampleAvailable: Boolean(similarExpression),
    learnerId: input.learnerId,
    countryCode: input.countryCode,
    grade: input.grade,
    subject: input.subject,
  });
  return {
    eligible: fallbackReasons.length === 0,
    similarExpression,
    fallbackReasons,
  } as const;
}

/** Call sites use this inverse to preserve the established legacy path only when required. */
export function shouldGenerateLegacyTutorExplanation(launch: ReturnType<typeof resolveTutorArithmeticLaunch>) {
  return !launch.eligible;
}
