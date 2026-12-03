import { parseRationalAnswer } from '../explanation-v2/math.ts';

type Rational = { n: bigint; d: bigint };

export type FractionOperation = 'subtraction' | 'comparison' | 'multiplication' | 'division' | 'representation' | 'equivalent' | 'simplification' | 'number-line' | 'improper-to-mixed' | 'mixed-to-improper';
export type FractionTaskInput = { operation: FractionOperation; values: number[]; expression: string };
export type FractionTask = FractionTaskInput & {
  result: string;
  exact: Rational;
  comparison?: '<' | '=' | '>';
  expectedAnswer: string;
  interval?: { min: number; max: number; position: number };
  steps: Array<{ ref: string; explanation: string; question?: string; expectedAnswer?: string; board: 'fraction-bars' | 'number-line'; hints: string[]; feedback: string; demonstration: string }>;
};

const abs = (n: bigint) => n < 0n ? -n : n;
const gcd = (a: bigint, b: bigint): bigint => { a=abs(a);b=abs(b);while(b){[a,b]=[b,a%b];}return a||1n; };
const normalized = (n: bigint,d: bigint): Rational => {
  if(d===0n)throw new Error('fraction_division_by_zero');
  const sign=d<0n?-1n:1n,g=gcd(n,d);
  return {n:sign*n/g,d:abs(d)/g};
};
const add=(a:Rational,b:Rational)=>normalized(a.n*b.d+b.n*a.d,a.d*b.d);
const sub=(a:Rational,b:Rational)=>normalized(a.n*b.d-b.n*a.d,a.d*b.d);
const mul=(a:Rational,b:Rational)=>normalized(a.n*b.n,a.d*b.d);
const div=(a:Rational,b:Rational)=>normalized(a.n*b.d,a.d*b.n);
const cmp=(a:Rational,b:Rational)=>{const x=a.n*b.d-b.n*a.d;return x<0n?-1:x>0n?1:0;};
const text=(r:Rational)=>r.d===1n?String(r.n):`${r.n}/${r.d}`;
const value=(n:number,d:number)=>normalized(BigInt(n),BigInt(d));
const inputSafe=(values:number[])=>values.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=10000);

export function parseUnifiedFractionExpression(raw:string):FractionTaskInput|null {
  const s=raw.trim();let m:string[]|null;
  m=s.match(/^(\d+)\s*\/\s*(\d+)\s*([−-])\s*(\d+)\s*\/\s*(\d+)$/);if(m)return {operation:'subtraction',values:[m[1],m[2],m[4],m[5]].map(Number),expression:s};
  m=s.match(/^(\d+)\s*\/\s*(\d+)\s*([×*])\s*(\d+)\s*\/\s*(\d+)$/);if(m)return {operation:'multiplication',values:[m[1],m[2],m[4],m[5]].map(Number),expression:s};
  m=s.match(/^(\d+)\s*\/\s*(\d+)\s*÷\s*(\d+)\s*\/\s*(\d+)$/);if(m)return {operation:'division',values:m.slice(1,5).map(Number),expression:s};
  m=s.match(/^(\d+)\s*\/\s*(\d+)\s*\?\s*(\d+)\s*\/\s*(\d+)$/);if(m)return {operation:'comparison',values:m.slice(1,5).map(Number),expression:s};
  m=s.match(/^(\d+)\s*\/\s*(\d+)\s*=\s*\?\s*\/\s*(\d+)$/);if(m)return {operation:'equivalent',values:m.slice(1,4).map(Number),expression:s};
  m=s.match(/^(?:simplifier|simplify)\s+(\d+)\s*\/\s*(\d+)$/i);if(m)return {operation:'simplification',values:m.slice(1,3).map(Number),expression:s};
  m=s.match(/^(\d+)\s*\/\s*(\d+)\s+en\s+fraction\s+simplifiée$/i);if(m)return {operation:'simplification',values:m.slice(1,3).map(Number),expression:s};
  m=s.match(/^(\d+)\s*\/\s*(\d+)\s+en\s+nombre\s+mixte$/i);if(m)return {operation:'improper-to-mixed',values:m.slice(1,3).map(Number),expression:s};
  m=s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)\s+en\s+fraction\s+impropre$/i);if(m)return {operation:'mixed-to-improper',values:m.slice(1,4).map(Number),expression:s};
  m=s.match(/^placer\s+(\d+)\s*\/\s*(\d+)\s+sur\s+la\s+droite$/i);if(m)return {operation:'number-line',values:m.slice(1,3).map(Number),expression:s};
  m=s.match(/^(\d+)\s*\/\s*(\d+)$/);if(m)return {operation:'representation',values:m.slice(1,3).map(Number),expression:s};
  return null;
}

export function isAdvancedFractionExpression(expression:string){return parseUnifiedFractionExpression(expression)!==null;}

function safeOperand(n:number,d:number){if(d<=0||Math.abs(n)>10000||d>10000)throw new Error('fraction_operand_out_of_range');return value(n,d);}

export function buildUnifiedFractionTask(input:FractionTaskInput):FractionTask {
  if(!inputSafe(input.values))throw new Error('fraction_operand_out_of_range');
  const parsedExpression=parseUnifiedFractionExpression(input.expression);
  if(!parsedExpression||parsedExpression.operation!==input.operation||parsedExpression.values.length!==input.values.length||parsedExpression.values.some((part,index)=>part!==input.values[index]))throw new Error('fraction_expression_operands_mismatch');
  const v=input.values;let exact:Rational=value(0,1);let result='';let expectedAnswer='';let explanation='';let question='';let board:'fraction-bars'|'number-line'='fraction-bars';let interval:FractionTask['interval'];
  if(input.operation==='mixed-to-improper'){
    if(v.length!==3||v[0]<0||v[2]<=0||v[1]<0||v[1]>=v[2])throw new Error('invalid_mixed_fraction');
    exact=safeOperand(v[0]*v[2]+v[1],v[2]);result=text(exact);expectedAnswer=result;explanation=`Le tout ${v[0]} contient ${v[0]*v[2]} parts de taille 1/${v[2]}. Ajoutons les ${v[1]} parts restantes.`;question=`Combien de parts de taille 1/${v[2]} y a-t-il en tout ? Écris la fraction impropre.`;
  }else{
    if(v.length<2)throw new Error('fraction_values_required');const a=safeOperand(v[0],v[1]);
    if(input.operation==='representation') { exact=a;result=text(a);expectedAnswer=result;explanation=`Dans ${v[0]}/${v[1]}, le dénominateur partage le tout en ${v[1]} parts égales et le numérateur indique ${v[0]} parts prises.`;question=`Quelle fraction représente ${v[0]} parts prises parmi ${v[1]} parts égales ?`; }
    else if(input.operation==='number-line') { exact=a;result=text(a);board='number-line';const q=a.n/a.d;const rem=a.n%a.d;const exactInteger=rem===0n;const min=Number(exactInteger?q-1n:q),max=Number(exactInteger?q:q+1n);interval={min,max,position:exactInteger?100:Number(rem*10000n/a.d)/100};expectedAnswer=exactInteger?String(q):`${min} à ${max}`;explanation=exactInteger?`${text(a)} vaut exactement ${q}, un entier. Plaçons le point sur cette graduation.`:`La fraction ${text(a)} représente ${v[0]} parts de taille 1/${v[1]}. Repérons sa position entre deux entiers consécutifs.`;question=exactInteger?`Sur quelle graduation entière placer ${text(a)} ?`:`Entre quels entiers consécutifs se place ${text(a)} ?`; }
    else if(input.operation==='simplification'||input.operation==='improper-to-mixed'){
      exact=a;result=text(a);
      if(input.operation==='improper-to-mixed'){
        if(v[0]<=v[1])throw new Error('fraction_is_not_improper');const whole=a.n/a.d,rem=a.n%a.d;expectedAnswer=rem===0n?String(whole):`${whole} ${rem}/${a.d}`;result=expectedAnswer;explanation=`Chaque groupe de ${v[1]} parts forme un entier. Regroupons ${v[0]} parts en entiers et parts restantes.`;question=`Combien d’entiers complets et de parts restent dans ${v[0]}/${v[1]} ?`;
      }else{expectedAnswer=result;explanation=`Une fraction garde la même valeur si son numérateur et son dénominateur sont divisés par le même facteur. Cherchons leur plus grand diviseur commun.`;question=`Quelle est la forme irréductible de ${v[0]}/${v[1]} ?`;}
    }
    else if(input.operation==='equivalent'){
      if(v.length!==3||v[2]<=0||v[2]%v[1]!==0)throw new Error('unsupported_equivalent_denominator');exact=a;const n=BigInt(v[0])*(BigInt(v[2])/BigInt(v[1]));result=`${n}/${v[2]}`;expectedAnswer=String(n);explanation=`Pour passer de ${v[1]} parts à ${v[2]} parts de même taille, chaque part est partagée en ${v[2]/v[1]}. On multiplie le numérateur par ce même facteur.`;question=`Quel numérateur faut-il pour que ${v[0]}/${v[1]} = ?/${v[2]} ?`;
    }
    else{
      if(v.length!==4)throw new Error('two_fraction_operands_required');const b=safeOperand(v[2],v[3]);
      if(input.operation==='subtraction'){exact=sub(a,b);if(exact.n<0n)throw new Error('negative_fraction_difference_unsupported');explanation=`Pour soustraire, exprimons ${text(a)} et ${text(b)} avec des parts de même taille, puis retirons les parts de ${text(b)}.`;question=`Combien vaut ${text(a)} − ${text(b)} ?`;}
      else if(input.operation==='multiplication'){exact=mul(a,b);explanation=`Multiplions les numérateurs entre eux et les dénominateurs entre eux : ${v[0]} × ${v[2]} parts sur ${v[1]} × ${v[3]} parts égales.`;question=`Quel produit exact obtient-on pour ${text(a)} × ${text(b)} ?`;}
      else if(input.operation==='division'){if(b.n===0n)throw new Error('fraction_division_by_zero');exact=div(a,b);explanation=`Diviser par ${text(b)}, c’est multiplier par son inverse ${b.d}/${b.n}. Vérifions ensuite en remultipliant le quotient par ${text(b)}.`;question=`Quel quotient exact obtient-on pour ${text(a)} ÷ ${text(b)} ?`;}
      else if(input.operation==='comparison'){const order=cmp(a,b);exact=value(order,1);result=order<0?'<':order>0?'>':'=';expectedAnswer=result;explanation=`Comparons ${text(a)} et ${text(b)}. Utilisons des parts de même taille ou des produits croisés positifs pour comparer leurs valeurs.`;question=`Quel signe compare correctement ${text(a)} et ${text(b)} : <, > ou = ?`;}
      else throw new Error('unsupported_fraction_operation');
      if(input.operation!=='comparison') result=text(exact);
      expectedAnswer=input.operation==='comparison'?result:result;
    }
  }
  if(!result||!expectedAnswer||!explanation||!question)throw new Error('unsupported_fraction_operation');
  const hints=input.operation==='division'?['Garde la première fraction et multiplie par l’inverse de la seconde.','Inverse uniquement la fraction qui divise.']:input.operation==='comparison'?['Compare avec le même dénominateur.','Multiplie les deux numérateurs par le dénominateur opposé.']:['Repère le nombre et la taille des parts égales.','Vérifie que la valeur reste identique après la transformation.'];
  const feedback=input.operation==='comparison'?'Compare les deux valeurs sans regarder seulement les numérateurs.':'Vérifie les parts utilisées et simplifie seulement en divisant haut et bas par le même facteur.';
  const demonstration=`${input.expression} = ${result}. Vérification : ${input.operation==='division'?'multiplier le quotient par le diviseur redonne le dividende.':'la représentation conserve exactement la valeur de départ.'}`;
  const steps:FractionTask['steps']=[
    {ref:'fraction:advanced:intro',explanation,board,hints,feedback,demonstration},
    {ref:'fraction:advanced:checkpoint',explanation:`Résolvons maintenant : ${input.expression}.`,question,expectedAnswer,board,hints,feedback,demonstration},
    {ref:'fraction:advanced:verify',explanation:`Vérifions que ${result} respecte la représentation et l’opération demandées.`,board,hints,feedback,demonstration},
    {ref:'fraction:advanced:complete',explanation:`Résultat exact : ${result}. ${demonstration}`,board,hints,feedback,demonstration},
  ];
  return {...input,result,exact,expectedAnswer,interval,steps, ...(input.operation==='comparison'?{comparison:result as '<'|'='|'>'}:{})};
}

export function gradeUnifiedFractionAnswer(raw:string,task:FractionTask){
  const clean=(s:string)=>s.trim().replace(/\s+/g,'').replace(/−/g,'-').toLowerCase();
  if(task.operation==='comparison')return clean(raw)===task.expectedAnswer;
  if(task.operation==='equivalent')return /^\d+$/.test(raw.trim())&&clean(raw)===task.expectedAnswer;
  if(task.operation==='number-line')return clean(raw).replace(/et/g,'à')===clean(task.expectedAnswer);
  const mixed=raw.trim().match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  const parsed=mixed
    ? normalized(BigInt(mixed[1])*BigInt(mixed[3])+BigInt(mixed[2]),BigInt(mixed[3]))
    : (()=>{const parsed=parseRationalAnswer(raw);return parsed?normalized(parsed.numerator,parsed.denominator):null;})();
  if(!parsed)return false;
  const expected=parseRationalAnswer(task.expectedAnswer);
  if(expected)return parsed.n===expected.numerator&&parsed.d===expected.denominator;
  return clean(raw)===clean(task.expectedAnswer);
}
