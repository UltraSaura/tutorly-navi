import { describe, expect, it } from 'vitest';
import { calculateGeometry, geometryAnswerMatches } from './unifiedGeometryEngine';

describe('deterministic geometry calculations',()=>{
  it('measures exact and approximate values with explicit tolerances',()=>{
    expect(calculateGeometry({kind:'distance',points:[{x:0,y:0},{x:3,y:4}]})).toMatchObject({answer:'5',exact:true,tolerance:0});
    const circle=calculateGeometry({kind:'circle-circumference',points:[],dimensions:[2]})!;
    expect(circle.answer).toBe('12.566');expect(geometryAnswerMatches(circle,'12.57')).toBe(true);expect(geometryAnswerMatches(circle,'12.8')).toBe(false);
    expect(calculateGeometry({kind:'distance',points:[{x:1,y:1},{x:1,y:1}]})).toBeNull();
  });
  it('rejects degenerate polygons and classifies valid figures from coordinates',()=>{
    expect(calculateGeometry({kind:'classify-triangle',points:[{x:0,y:0},{x:1,y:1},{x:2,y:2}]})).toBeNull();
    expect(calculateGeometry({kind:'classify-triangle',points:[{x:0,y:0},{x:3,y:0},{x:0,y:4}]})).toMatchObject({answer:'scalène, rectangle'});
    expect(calculateGeometry({kind:'classify-quadrilateral',points:[{x:0,y:0},{x:4,y:0},{x:4,y:3},{x:0,y:3}]})).toMatchObject({answer:'rectangle'});
  });
  it('computes perimeter, exact polygon area, circle, prism volume and surface area',()=>{
    const rectangle=[{x:0,y:0},{x:4,y:0},{x:4,y:3},{x:0,y:3}];
    expect(calculateGeometry({kind:'perimeter',points:rectangle})?.answer).toBe('14');
    expect(calculateGeometry({kind:'polygon-area',points:rectangle})?.answer).toBe('12');
    expect(calculateGeometry({kind:'prism-volume',points:[],dimensions:[3,4,5]})?.answer).toBe('60');
    expect(calculateGeometry({kind:'prism-surface-area',points:[],dimensions:[3,4,5]})?.answer).toBe('94');
    expect(calculateGeometry({kind:'net-face-count',points:[],dimensions:[6]})?.answer).toBe('6');
    expect(calculateGeometry({kind:'circle-area',points:[],dimensions:[2]})?.answer).toBe('12.566');
  });
  it('preserves transformation invariants and verifies Pythagoras and Thales configurations',()=>{
    expect(calculateGeometry({kind:'reflect-axis',points:[{x:0,y:0},{x:2,y:0}],axisX:1})?.answer).toBe('2;0|0;0');
    expect(calculateGeometry({kind:'pythagoras-converse',points:[{x:0,y:0},{x:3,y:0},{x:0,y:4}]})?.answer).toBe('rectangle');
    const thales=[{x:0,y:0},{x:4,y:0},{x:0,y:4},{x:2,y:0},{x:0,y:2}];
    expect(calculateGeometry({kind:'thales',points:thales})?.answer).toBe('oui');
    expect(calculateGeometry({kind:'thales-converse',points:thales})?.answer).toBe('parallèles');
    expect(calculateGeometry({kind:'right-triangle-trigonometry',points:[{x:0,y:0},{x:3,y:0},{x:0,y:4}],relation:'sin',angleVertexIndex:1})?.answer).toBe('0.8');
  });
  it('requires computed claims for proof and rejects malformed configuration',()=>{
    expect(calculateGeometry({kind:'proof-step',points:[{x:0,y:0},{x:2,y:0},{x:0,y:2}],claim:'right-triangle'})?.answer).toBe('true');
    expect(calculateGeometry({kind:'proof-step',points:[{x:0,y:0},{x:2,y:0}],claim:'parallel'})).toBeNull();
    expect(calculateGeometry({kind:'prism-volume',points:[],dimensions:[2,0,4]})).toBeNull();
  });
});
