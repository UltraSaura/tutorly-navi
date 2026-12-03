import { describe, expect, it } from 'vitest';
import { InteractiveActivitySchema } from './activityContract';
import { quadraticExpression, quadraticRoots, quadraticValue } from './quadraticFunction';
import { existingMathActivitySamples } from '@/features/explanations/unifiedExistingMathActivity';

describe('deterministic quadratic graph engine',()=>{
  it('evaluates a vertex-form quadratic and exposes its vertex and roots',()=>{
    const f={a:1,h:1,k:-4};
    expect(quadraticExpression(f)).toBe('f(x) = (x − 1)² − 4');
    expect(quadraticValue(f,1)).toBe(-4);
    expect(quadraticValue(f,3)).toBe(0);
    expect(quadraticRoots(f)).toEqual([-1,3]);
  });
  it('supports downward curves and repeated/no real roots',()=>{
    expect(quadraticRoots({a:-1,h:0,k:0})).toEqual([0]);
    expect(quadraticRoots({a:1,h:0,k:3})).toEqual([]);
    expect(quadraticValue({a:-2,h:-1,k:2},0)).toBe(0);
  });
  it('rejects invalid coefficients in the interactive activity contract',()=>{
    const spec={schemaVersion:1,id:'quadratic',kind:'quadratic-function',title:'Parabole',prompt:'Observe le sommet.',schoolLevel:'2nde',target:{a:1,h:1,k:-4}};
    expect(InteractiveActivitySchema.safeParse(spec).success).toBe(true);
    expect(InteractiveActivitySchema.safeParse({...spec,target:{...spec.target,a:0}}).success).toBe(false);
    expect(()=>quadraticValue({a:0,h:0,k:0},1)).toThrow('invalid_quadratic_function');
  });
  it('keeps an authored affine activity linked to its live table and intersection specification',()=>{
    const affine=InteractiveActivitySchema.safeParse(existingMathActivitySamples['function:y=2x+1']);
    expect(affine.success, affine.success ? '' : JSON.stringify(affine.error.issues)).toBe(true);
    if(affine.success&&affine.data.kind==='linear-function'){
      expect(affine.data.comparisonLine).toEqual({m:0,b:3});
      expect((affine.data.target.m*1)+affine.data.target.b).toBe(3);
      expect((affine.data.comparisonLine.m*1)+affine.data.comparisonLine.b).toBe(3);
    }
  });
});
