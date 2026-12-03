export type QuadraticFunction = { a: number; h: number; k: number };
export function quadraticValue({a,h,k}:QuadraticFunction,x:number){
  if(!Number.isFinite(a)||a===0||!Number.isFinite(h)||!Number.isFinite(k)||!Number.isFinite(x))throw new Error('invalid_quadratic_function');
  const y=a*(x-h)**2+k;if(!Number.isFinite(y))throw new Error('quadratic_value_out_of_range');return y;
}
export function quadraticRoots(value:QuadraticFunction){
  if(value.a===0)throw new Error('invalid_quadratic_function');const discriminant=-value.k/value.a;
  if(discriminant<0)return [] as number[];const root=Math.sqrt(discriminant);return root===0?[value.h]:[value.h-root,value.h+root];
}
export function quadraticExpression({a,h,k}:QuadraticFunction){
  const factor=a===1?'':a===-1?'−':`${a}`;const variable=h===0?'x':`(x ${h<0?'+':'−'} ${Math.abs(h)})`;const offset=k===0?'':` ${k<0?'−':'+'} ${Math.abs(k)}`;return `f(x) = ${factor}${variable}²${offset}`;
}
