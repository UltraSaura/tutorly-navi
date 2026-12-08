import { describe, expect, it } from 'vitest';
import { describeStatistics, statisticAnswerMatches, statisticText } from './descriptiveStatistics';
describe('descriptive statistics',()=>{
  const rows=[{value:8,count:1},{value:2,count:1},{value:6,count:1},{value:4,count:1}];
  it('computes sorted descriptive measures with exact arithmetic',()=>{
    const s=describeStatistics(rows,'nearest-rank');
    expect(s.count).toBe(4);expect(s.sum).toBe(20n);
    expect(statisticText(s.mean)).toBe('5');expect(statisticText(s.median)).toBe('5');
    expect(s.range).toBe(6);expect(statisticText(s.q1)).toBe('2');expect(statisticText(s.q3)).toBe('6');
    expect(statisticText(s.variance)).toBe('5');expect(s.standardDeviation).toBeCloseTo(Math.sqrt(5));
  });
  it('uses the explicitly requested quartile convention',()=>{
    const s=describeStatistics(rows,'linear-interpolation');
    expect(statisticText(s.q1)).toBe('7/2');expect(statisticText(s.q3)).toBe('13/2');
  });
  it('merges repeated values and respects effectifs and negative values',()=>{
    const s=describeStatistics([{value:4,count:2},{value:-2,count:1},{value:4,count:1}],'nearest-rank');
    expect(s.count).toBe(4);expect(statisticText(s.mean)).toBe('5/2');
    expect(statisticText(s.median)).toBe('4');expect(s.frequencies.map(row=>statisticText(row.frequency))).toEqual(['1/4','3/4']);
    expect(statisticAnswerMatches(s.mean,'2,5')).toBe(true);
    expect(statisticAnswerMatches(s.mean,'10/4')).toBe(true);
    expect(statisticAnswerMatches(s.mean,'5/0')).toBe(false);
    expect(statisticAnswerMatches(s.mean,'2.51')).toBe(false);
  });
  it('supports a constant series and rejects invalid input',()=>{
    const s=describeStatistics([{value:-3,count:7}],'nearest-rank');
    expect(s.range).toBe(0);expect(s.standardDeviation).toBe(0);expect(statisticText(s.median)).toBe('-3');
    expect(()=>describeStatistics([],'nearest-rank')).toThrow();
    expect(()=>describeStatistics([{value:2,count:0}],'nearest-rank')).toThrow();
    expect(()=>describeStatistics([{value:2,count:10000},{value:3,count:1}],'nearest-rank')).toThrow();
    expect(()=>describeStatistics(rows,'unknown' as never)).toThrow();
  });
});
