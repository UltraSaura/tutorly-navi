import { describe, expect, it } from 'vitest';
import { buildGuardianProgressCsv, csvCell } from '../../supabase/functions/_shared/csv-export';

describe('guardian progress CSV export', () => {
  it('quotes CSV delimiters and quotes', () => {
    expect(csvCell('A,"B"')).toBe('"A,""B"""');
  });

  it('neutralizes spreadsheet formulas in user controlled text', () => {
    expect(csvCell('=HYPERLINK("https://example.test")', true)).toBe('"\'=HYPERLINK(""https://example.test"")"');
    expect(csvCell('-5')).toBe('"-5"');
  });

  it('exports only report fields and safely formats text', () => {
    const report = buildGuardianProgressCsv({ firstName: '=CMD', lastName: 'Child', grade: 'CM2' }, [{
      createdAt: '2026-12-11T00:00:00.000Z', subject: 'Math', content: '@SUM(1,2)', isCorrect: false, attempts: 2, seconds: 45,
    }]);
    expect(report).toContain("\"'=CMD Child\"");
    expect(report).toContain("\"'@SUM(1,2)\"");
    expect(report).toContain('"Incorrect","2","45"');
    expect(report).not.toContain('email');
  });
});
