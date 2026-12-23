import { describe, expect, it } from 'vitest';
import { currentSchoolStartYear, formatSchoolYear, schoolYearChoices } from './schoolYears';

describe('school year selector', () => {
  it('suggests the previous start year from January through August', () => {
    expect(currentSchoolStartYear(new Date(2027, 0, 1))).toBe(2026);
    expect(currentSchoolStartYear(new Date(2027, 7, 31))).toBe(2026);
  });
  it('suggests the new school year on September 1', () => {
    expect(currentSchoolStartYear(new Date(2027, 8, 1))).toBe(2027);
    expect(formatSchoolYear(2027)).toBe('2027-2028');
  });
  it('offers recent and future years and a valid default', () => {
    expect(schoolYearChoices(new Date(2026, 11, 19))).toEqual({
      current: 2026, years: [2023, 2024, 2025, 2026, 2027, 2028, 2029],
    });
  });
  it('never offers a year the existing server contract rejects', () => {
    expect(schoolYearChoices(new Date(2000, 0, 1)).years[0]).toBe(2000);
    expect(schoolYearChoices(new Date(2099, 8, 1)).years.at(-1)).toBe(2098);
  });
});
