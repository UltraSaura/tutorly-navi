import algebra from './fixtures/phase7/algebra-expand-product.json';
import equation from './fixtures/phase7/linear-equation-two-sides.json';
import inequality from './fixtures/phase7/negative-coefficient-inequality.json';
import system from './fixtures/phase7/linear-system-intersection.json';
import coordinates from './fixtures/phase7/cartesian-coordinate-point.json';
import affine from './fixtures/phase7/affine-function-graph.json';
import fit from './fixtures/phase7/least-squares-line-fit.json';
import quadratic from './fixtures/phase7/quadratic-vertex-form.json';

/** Synthetic, provider-free and unapproved examples bound to IDs read from the existing curriculum catalogue. */
export const phase7TeachingFixtures:Record<string,unknown>={
  'algebra:expand:(x+2)(x+3)':algebra,
  'equation:variables:2(x+3)=x+10':equation,
  'inequality:negative:2x+3>5x-6':inequality,
  'system:unique:2x+y=5;x-y=1':system,
  'coordinate:(3,2)':coordinates,
  'function:y=2x+1':affine,
  'graph:fit':fit,
  'quadratic:y=(x-1)^2-4':quadratic,
};
