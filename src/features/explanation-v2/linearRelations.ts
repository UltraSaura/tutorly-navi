export type ExactRational = { numerator: bigint; denominator: bigint };
export type LinearForm = { x: ExactRational; y: ExactRational; constant: ExactRational };
export type RelationSolution = { kind: 'unique'; expression: string; solution: ExactRational; steps: string[]; inequalityDirectionReversed: boolean }
  | { kind: 'all' | 'none'; expression: string; solution: null; steps: string[]; inequalityDirectionReversed: false };
export type LinearSystemSolution = { kind: 'unique'; x: ExactRational; y: ExactRational; steps: string[] }
  | { kind: 'all' | 'none'; steps: string[] };

const abs = (n: bigint) => n < 0n ? -n : n;
function gcd(a: bigint, b: bigint): bigint { a=abs(a);b=abs(b);while(b){[a,b]=[b,a%b];}return a||1n; }
function r(n: bigint, d = 1n): ExactRational {
  if (!d) throw new Error('division_by_zero');
  const sign=d<0n?-1n:1n, divisor=gcd(n,d);
  return { numerator: sign*n/divisor, denominator: abs(d)/divisor };
}
const addR=(a:ExactRational,b:ExactRational)=>r(a.numerator*b.denominator+b.numerator*a.denominator,a.denominator*b.denominator);
const negR=(a:ExactRational)=>r(-a.numerator,a.denominator);
const subR=(a:ExactRational,b:ExactRational)=>addR(a,negR(b));
const mulR=(a:ExactRational,b:ExactRational)=>r(a.numerator*b.numerator,a.denominator*b.denominator);
const divR=(a:ExactRational,b:ExactRational)=>{if(!b.numerator)throw new Error('division_by_zero');return r(a.numerator*b.denominator,a.denominator*b.numerator);};
const cmpR=(a:ExactRational,b:ExactRational)=>{const d=a.numerator*b.denominator-b.numerator*a.denominator;return d<0n?-1:d>0n?1:0;};
export const exactRationalText=(value:ExactRational)=>value.denominator===1n?String(value.numerator):`${value.numerator}/${value.denominator}`;
const constant=(value:ExactRational):LinearForm=>({x:r(0n),y:r(0n),constant:value});
const variable=(name:string):LinearForm=>({x:r(name==='x'?1n:0n),y:r(name==='y'?1n:0n),constant:r(0n)});
function combine(a:LinearForm,b:LinearForm,sign:1|-1):LinearForm{return {x:sign===1?addR(a.x,b.x):subR(a.x,b.x),y:sign===1?addR(a.y,b.y):subR(a.y,b.y),constant:sign===1?addR(a.constant,b.constant):subR(a.constant,b.constant)};}
function scaleForm(a:LinearForm,factor:ExactRational):LinearForm{return {x:mulR(a.x,factor),y:mulR(a.y,factor),constant:mulR(a.constant,factor)};}
function product(a:LinearForm,b:LinearForm):LinearForm {
  const aVariable=!!a.x.numerator||!!a.y.numerator,bVariable=!!b.x.numerator||!!b.y.numerator;
  if(aVariable&&bVariable)throw new Error('nonlinear_product_unsupported');
  return aVariable?scaleForm(a,b.constant):scaleForm(b,a.constant);
}
const beginsAtom=(token?:string)=>Boolean(token&&(token==='('||token==='x'||token==='y'||/^\d/.test(token)));
function parseLinear(source:string):LinearForm {
  const cleaned=source.replace(/−/g,'-').replace(/\s+/g,'');
  const tokens=cleaned.match(/\d+\/\d+|\d+|x|y|[()+\-*×/]/g)||[];
  if(!tokens.length||tokens.join('')!==cleaned)throw new Error('invalid_linear_expression');
  let index=0;
  const peek=()=>tokens[index];const take=()=>tokens[index++];
  const atom=():LinearForm=>{
    const token=take();
    if(token==='('){const value=sum();if(take()!==')')throw new Error('unclosed_parenthesis');return value;}
    if(token==='x'||token==='y')return variable(token);
    if(/^\d/.test(token||'')){const parts=String(token).split('/').map(BigInt);if(parts.length===2&&!parts[1])throw new Error('zero_fraction_denominator');return constant(r(parts[0],parts[1]??1n));}
    throw new Error('invalid_linear_atom');
  };
  const unary=():LinearForm=>{if(peek()==='+'){take();return unary();}if(peek()==='-'){take();return scaleForm(unary(),r(-1n));}return atom();};
  const term=():LinearForm=>{
    let value=unary();
    while(peek()==='*'||peek()==='×'||peek()==='/'||beginsAtom(peek())){
      const operator=peek();if(operator==='*'||operator==='×'||operator==='/')take();
      const next=unary();
      if(operator==='/'){
        if(next.x.numerator||next.y.numerator)throw new Error('division_by_variable_unsupported');
        value=scaleForm(value,divR(r(1n),next.constant));
      }else value=product(value,next);
    }
    return value;
  };
  const sum=():LinearForm=>{let value=term();while(peek()==='+'||peek()==='-'){const sign=take()==='+'?1:-1;value=combine(value,term(),sign);}return value;};
  const result=sum();if(index!==tokens.length)throw new Error('unexpected_linear_token');return result;
}
const relationPattern=/^(.*?)(<=|>=|=|<|>)(.*)$/;
function relationParts(source:string){const match=relationPattern.exec(source.trim());if(!match)throw new Error('relation_operator_required');return {left:parseLinear(match[1]),operator:match[2] as '='|'<'|'>'|'<='|'>=',right:parseLinear(match[3])};}
function linearText(form:LinearForm){
  const terms:Array<[string,ExactRational]>=[['x',form.x],['y',form.y],['',form.constant]];let out='';
  for(const [name,value] of terms){if(!value.numerator)continue;const negative=value.numerator<0n;const absValue=r(abs(value.numerator),value.denominator);const coefficient=exactRationalText(absValue);const body=name?(coefficient==='1'?name:`${coefficient}${name}`):coefficient;out+=!out?(negative?`−${body}`:body):negative?` − ${body}`:` + ${body}`;}
  return out||'0';
}
function relationFlip(operator:'='|'<'|'>'|'<='|'>='){return operator==='<'?'>':operator==='>'?'<':operator==='<='?'>=':operator==='>='?'<=':'=';}

/** Exact parser/solver for one-variable linear equalities and inequalities with grouped terms and rational coefficients. */
export function solveLinearRelation(expression:string):RelationSolution {
  const {left,operator,right}=relationParts(expression);
  if(left.y.numerator||right.y.numerator)throw new Error('unexpected_y_variable');
  const coefficient=subR(left.x,right.x),constantTerm=subR(left.constant,right.constant);
  if(!coefficient.numerator){const sign=cmpR(constantTerm,r(0n));const holds=operator==='='?sign===0:operator==='<'?sign<0:operator==='>'?sign>0:operator==='<='?sign<=0:sign>=0;
    return {kind:holds?'all':'none',expression,solution:null,steps:[holds?'Both sides are identical, so every real value satisfies the relation.':'The variable terms cancel but the remaining constants contradict the relation; there is no solution.'],inequalityDirectionReversed:false};}
  const solution=divR(negR(constantTerm),coefficient);const flipped=operator!=='='&&coefficient.numerator<0n;const finalOperator=flipped?relationFlip(operator):operator;
  const steps=[`Collect variable terms and constants on their respective sides: ${exactRationalText(coefficient)}x ${constantTerm.numerator<0n?'−':'+'} ${exactRationalText(r(abs(constantTerm.numerator),constantTerm.denominator))} ${operator} 0.`,`Divide both sides by ${exactRationalText(coefficient)}.${flipped?' Because this divisor is negative, reverse the inequality direction.':''}`,`x ${finalOperator} ${exactRationalText(solution)}`];
  return {kind:'unique',expression,solution,steps,inequalityDirectionReversed:flipped};
}

/** Solves two linear equations by exact determinants and distinguishes inconsistent/dependent systems. */
export function solveLinearSystem(expression:string):LinearSystemSolution {
  const equations=expression.split(';');if(equations.length!==2)throw new Error('two_equations_required');
  const rows=equations.map(text=>{const parts=relationParts(text);if(parts.operator!=='=')throw new Error('system_requires_equalities');return {a:subR(parts.left.x,parts.right.x),b:subR(parts.left.y,parts.right.y),c:subR(parts.right.constant,parts.left.constant)};});
  const [first,second]=rows;const determinant=subR(mulR(first.a,second.b),mulR(second.a,first.b));
  if(!determinant.numerator){
    const firstHasVariables=Boolean(first.a.numerator||first.b.numerator);
    const secondHasVariables=Boolean(second.a.numerator||second.b.numerator);
    const reference=firstHasVariables?first:second,other=firstHasVariables?second:first;
    const sameLine=!firstHasVariables&&!secondHasVariables
      ? !first.c.numerator&&!second.c.numerator
      : !subR(mulR(reference.a,other.c),mulR(other.a,reference.c)).numerator&&!subR(mulR(reference.b,other.c),mulR(other.b,reference.c)).numerator;
    return {kind:sameLine?'all':'none',steps:[sameLine?'Les deux équations décrivent la même droite : le système possède une infinité de solutions.':'Les équations ont des coefficients proportionnels mais des constantes incompatibles : aucune solution.']};}
  const x=divR(subR(mulR(first.c,second.b),mulR(second.c,first.b)),determinant);
  const y=divR(subR(mulR(first.a,second.c),mulR(second.a,first.c)),determinant);
  return {kind:'unique',x,y,steps:[`Le déterminant vaut ${exactRationalText(determinant)}, donc les droites se coupent en un point.`,`La solution commune est x = ${exactRationalText(x)} et y = ${exactRationalText(y)}.`,`Vérification : substituer ces deux valeurs dans chacune des équations.`]};
}
