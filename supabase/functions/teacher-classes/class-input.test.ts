import { describe, expect, it } from 'vitest';
import { parseClassInput } from './class-input';

const sample = {
  name: ' CM2 A ',
  country_code: 'FR',
  level_code: 'CM2',
  subject_id: 'cf7c5892-9142-493d-8a2f-6575e48544b1',
  school_year: '2026-2027',
};

describe('parseClassInput', () => {
  it('normalizes curriculum codes and strips caller-supplied ownership', () => {
    expect(parseClassInput({ ...sample, teacher_id: 'other-teacher' })).toEqual({
      ...sample, name: 'CM2 A', country_code: 'fr', level_code: 'cm2',
    });
  });

  it.each([
    { name: '  ' },
    { name: 'a'.repeat(101) },
    { country_code: 'f_' },
    { level_code: 'c%' },
    { subject_id: 'math' },
    { school_year: '2026-2028' },
    { school_year: '26-27' },
    { name: null },
  ])('rejects invalid class fields %j', (invalid) => {
    expect(parseClassInput({ ...sample, ...invalid })).toBeNull();
  });
});
