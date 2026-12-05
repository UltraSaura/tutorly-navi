import { describe, expect, it } from 'vitest';
import { parsePrototypeExpression } from '@/utils/unifiedArithmeticEngine';
import { resolveTutorArithmeticLaunch, shouldGenerateLegacyTutorExplanation } from './tutorExplanationLaunch';

const livePreview = {
  learnerId: 'isolated-qa-learner',
  countryCode: 'fr',
  grade: 'CM1',
  language: 'fr',
  subject: 'math',
  hostname: 'stuwy-pj51kyiwk-stuwy.vercel.app',
  isDev: false,
  flagEnabled: true,
};

describe('Tutor homework explanation entry policy', () => {
  it('routes 23 × 4 to deterministic Unified Explain for each wrong answer without requiring a topic ID', () => {
    for (const wrongAnswer of ['4', '77', '90']) {
      // The submitted answer is deliberately not part of launch resolution.
      const launch = resolveTutorArithmeticLaunch({ ...livePreview, homeworkExpression: '23 × 4' });
      expect(wrongAnswer).not.toBe('92');
      expect(launch.eligible).toBe(true);
      expect(launch.fallbackReasons).toEqual([]);
      expect(launch.similarExpression).not.toBeNull();
      expect(shouldGenerateLegacyTutorExplanation(launch)).toBe(false);
      const selected = parsePrototypeExpression(launch.similarExpression!);
      expect(`${selected.left} × ${selected.right}`).not.toBe('23 × 4');
      expect(selected.left * selected.right).not.toBe(92);
    }
  });

  it('retains the safe legacy route when the feature, host, language, learner or task is unsupported', () => {
    const cases = [
      { flagEnabled: false },
      { hostname: 'stuwy.vercel.app' },
      { language: 'en' },
      { learnerId: undefined },
      { homeworkExpression: 'x + 3 = 9' },
    ];
    for (const overrides of cases) {
      const launch = resolveTutorArithmeticLaunch({ ...livePreview, homeworkExpression: '23 × 4', ...overrides });
      expect(launch.eligible).toBe(false);
      expect(shouldGenerateLegacyTutorExplanation(launch)).toBe(true);
    }
  });
});
