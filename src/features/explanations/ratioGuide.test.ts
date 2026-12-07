import { describe, expect, it } from 'vitest';
import { buildUnifiedNumberTask } from './unifiedNumberEngine';
import { buildRatioGuide, gradeRatioGuideAnswer } from './ratioGuide';
describe('ratio guide', () => {
  it('derives the unit exactly without giving the final answer', () => {
    const task = buildUnifiedNumberTask({kind:'proportion-missing', values:['3','12','5']});
    const guide = buildRatioGuide(task)!;
    expect(guide.expected).toBe('4');
    expect(task.result).toBe('20');
    expect(gradeRatioGuideAnswer('4,00',guide)).toBe(true);
    expect(gradeRatioGuideAnswer('8/2',guide)).toBe(true);
    expect(gradeRatioGuideAnswer('20',guide)).toBe(false);
  });
  it.each(['percentage-of','percentage-increase','percentage-decrease'] as const)('guides %s through one percent',kind=>{
    const guide=buildRatioGuide(buildUnifiedNumberTask({kind,values:['25','80']}))!;
    expect(guide.expected).toBe('0,8');
    expect(gradeRatioGuideAnswer('4/5',guide)).toBe(true);
    expect(gradeRatioGuideAnswer('0.8',guide)).toBe(true);
    expect(gradeRatioGuideAnswer('1/0',guide)).toBe(false);
    expect(gradeRatioGuideAnswer('',guide)).toBe(false);
  });
  it('accepts exact nonterminating fractions but not approximations',()=>{
    const guide=buildRatioGuide(buildUnifiedNumberTask({kind:'proportion-missing',values:['3','1','5']}))!;
    expect(gradeRatioGuideAnswer('1/3',guide)).toBe(true);
    expect(gradeRatioGuideAnswer('0,333',guide)).toBe(false);
  });
  it('does not duplicate the main unit-rate checkpoint',()=>{
    expect(buildRatioGuide(buildUnifiedNumberTask({kind:'unit-rate',values:['3','12']}))).toBeNull();
  });
});
