import { describe, expect, it } from 'vitest';
import { fractionPartitionPreview } from './fractionPartitionPreview';
import { parseUnifiedFractionExpression } from './unifiedFractionOperations';

const preview = (expression: string) => fractionPartitionPreview(parseUnifiedFractionExpression(expression)!);

describe('fraction partition manipulation', () => {
  it('uses a common denominator while preserving both exact values', () => {
    expect(preview('3/4 ? 2/3')).toEqual([{ n: 9, d: 12 }, { n: 8, d: 12 }]);
    expect(preview('3/4 − 1/2')).toEqual([{ n: 3, d: 4 }, { n: 2, d: 4 }]);
  });
  it('repartitions equivalent fractions and simplifies one factor at a time', () => {
    expect(preview('3/4 = ?/8')).toEqual([{ n: 6, d: 8 }]);
    expect(preview('12/18 en fraction simplifiée')).toEqual([{ n: 6, d: 9 }]);
    expect(preview('5/7 en fraction simplifiée')).toBeNull();
  });
  it('declines unsupported or excessively dense visuals', () => {
    expect(preview('1/7 ? 1/8')).toBeNull();
    expect(preview('3/4 ? 2/4')).toBeNull();
    expect(preview('7/4 en fraction simplifiée')).toBeNull();
    expect(preview('3/4 × 2/3')).toBeNull();
  });
});
