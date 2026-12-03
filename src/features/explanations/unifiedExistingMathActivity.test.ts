import { describe, expect, it } from 'vitest';
import { InteractiveActivitySchema } from '@/features/explanation-v2/activityContract';
import { existingMathActivityExamples, existingMathActivitySamples } from './unifiedExistingMathActivity';

describe('reused Phase 7 activity fixtures', () => {
  it('passes each complete fixture through the original activity validator', () => {
    for (const expression of existingMathActivityExamples) {
      const parsed = InteractiveActivitySchema.safeParse(existingMathActivitySamples[expression]);
      expect(parsed.success, `${expression}: ${JSON.stringify(parsed.success ? null : parsed.error.issues)}`).toBe(true);
    }
  });
});
