/** Exact, provider-free arithmetic for decimal, percentage and proportionality examples. */
export type ExactRational = { numerator: bigint; denominator: bigint };
export type NumberTaskKind =
  | 'decimal-place-value' | 'decimal-addition' | 'decimal-subtraction' | 'decimal-multiplication'
  | 'decimal-division' | 'decimal-comparison' | 'decimal-number-line' | 'fraction-to-decimal'
  | 'percentage-of' | 'part-to-percentage' | 'proportion-missing' | 'unit-rate'
  | 'percentage-increase' | 'percentage-decrease';

export type NumberTaskInput = { kind: NumberTaskKind; values: string[]; expression?: string };
export type NumberTeachingStep = {
  ref: string; explanation: string; question?: string; expectedAnswer?: string;
  hints: string[]; feedback: string; demonstration: string; board: 'place-value' | 'number-line' | 'fraction-decimal' | 'percent-bar' | 'ratio-table';
};
export type UnifiedNumberTask = NumberTaskInput & {
  expression: string; result: string; exactResult: ExactRational; steps: NumberTeachingStep[];
};

const abs = (n: bigint) => n < 0n ? -n : n;
function gcd(a: bigint, b: bigint): bigint { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a || 1n; }
export function rational(numerator: bigint, denominator = 1n): ExactRational {
  if (denominator === 0n) throw new Error('division_by_zero');
  const sign = denominator < 0n ? -1n : 1n; const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor * sign, denominator: abs(denominator) / divisor };
}
export function parseExactNumber(value: string): ExactRational {
  const text = value.trim().replace(/\u202f|\u00a0/g, '').replace(',', '.');
  const match = text.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!match) throw new Error('invalid_decimal');
  const places = match[3]?.length ?? 0; const scale = 10n ** BigInt(places);
  const magnitude = BigInt(match[2]) * scale + BigInt(match[3] || '0');
  return rational((match[1] === '-' ? -1n : 1n) * magnitude, scale);
}
const add = (a: ExactRational, b: ExactRational) => rational(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator);
const sub = (a: ExactRational, b: ExactRational) => rational(a.numerator * b.denominator - b.numerator * a.denominator, a.denominator * b.denominator);
const mul = (a: ExactRational, b: ExactRational) => rational(a.numerator * b.numerator, a.denominator * b.denominator);
const div = (a: ExactRational, b: ExactRational) => rational(a.numerator * b.denominator, a.denominator * b.numerator);
const compare = (a: ExactRational, b: ExactRational) => { const d = a.numerator * b.denominator - b.numerator * a.denominator; return d < 0n ? -1 : d > 0n ? 1 : 0; };
export function formatExactDecimal(value: ExactRational, separator: ',' | '.' = ','): string {
  let den = value.denominator; let twos = 0; let fives = 0;
  while (den % 2n === 0n) { den /= 2n; twos++; } while (den % 5n === 0n) { den /= 5n; fives++; }
  if (den !== 1n) return `${value.numerator}/${value.denominator}`;
  const places = Math.max(twos, fives); const scale = 10n ** BigInt(places);
  const scaled = value.numerator * (scale / value.denominator);
  const negative = scaled < 0n; const digits = abs(scaled).toString().padStart(places + 1, '0');
  if (!places) return `${negative ? '-' : ''}${digits}`;
  const whole = digits.slice(0, -places); const fraction = digits.slice(-places).replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${fraction ? separator + fraction : ''}`;
}

type Resolved = { exact: ExactRational; expression: string; board: NumberTeachingStep['board']; explanation: string; question: string; expected: string; verifyExplanation: string; hints: string[]; demonstration: string; feedback: string };
function resolve(input: NumberTaskInput): Resolved {
  const v = input.values;
  const decimal = (i: number) => parseExactNumber(v[i]);
  const shown = (i: number) => v[i].replace('.', ',');
  switch (input.kind) {
    case 'decimal-addition': case 'decimal-subtraction': case 'decimal-multiplication': case 'decimal-division': {
      if (v.length !== 2) throw new Error('two_operands_required');
      const a = decimal(0), b = decimal(1); const op = input.kind === 'decimal-addition' ? '+' : input.kind === 'decimal-subtraction' ? '−' : input.kind === 'decimal-multiplication' ? '×' : '÷';
      const exact = input.kind === 'decimal-addition' ? add(a,b) : input.kind === 'decimal-subtraction' ? sub(a,b) : input.kind === 'decimal-multiplication' ? mul(a,b) : div(a,b);
      const result = formatExactDecimal(exact);
      const verifyExplanation = input.kind === 'decimal-addition'
        ? `Vérifions l’addition par la soustraction inverse : ${result} − ${shown(1)} doit redonner ${shown(0)}.`
        : input.kind === 'decimal-subtraction'
          ? `Vérifions la différence en ajoutant le nombre retiré : ${result} + ${shown(1)} doit redonner ${shown(0)}.`
          : input.kind === 'decimal-multiplication'
            ? `Vérifions le produit avec l’opération inverse : ${result} ÷ ${shown(1)} doit redonner ${shown(0)}.`
            : compare(b, rational(0n)) === 0
              ? `Le diviseur est nul : aucune division par zéro n’est définie, donc ce calcul ne peut pas être vérifié comme quotient.`
              : `Vérifions le quotient par la multiplication inverse : ${result} × ${shown(1)} doit redonner ${shown(0)}.`;
      if (input.kind === 'decimal-multiplication') {
        return { exact, expression: `${shown(0)} × ${shown(1)}`, board: 'place-value',
          explanation: 'Multiplie comme avec des nombres entiers après avoir repéré le nombre de chiffres décimaux de chaque facteur. Le produit doit ensuite être ramené à la bonne échelle.',
          question: `Quel produit exact obtient-on pour ${shown(0)} × ${shown(1)} ?`, expected: result,
          verifyExplanation: b.numerator === 0n ? 'Un produit dont un facteur est nul vaut zéro.' : verifyExplanation,
          hints: ['Compte les chiffres après la virgule dans chacun des deux facteurs.', 'Multiplie les entiers obtenus, puis divise le produit par une puissance de dix correspondant au nombre total de chiffres décimaux.'],
          demonstration: `${shown(0)} × ${shown(1)} = ${result}. La position de la virgule dépend de l’échelle des deux facteurs.`,
          feedback: 'Vérifie le produit des entiers, puis le nombre total de chiffres décimaux des deux facteurs.' };
      }
      if (input.kind === 'decimal-division') {
        return { exact, expression: `${shown(0)} ÷ ${shown(1)}`, board: 'place-value',
          explanation: 'On peut multiplier le dividende et le diviseur par la même puissance de dix pour obtenir un diviseur entier sans changer le quotient. Effectue ensuite la division.',
          question: `Quel quotient exact obtient-on pour ${shown(0)} ÷ ${shown(1)} ?`, expected: result, verifyExplanation,
          hints: ['Repère combien de chiffres suivent la virgule du diviseur.', 'Multiplie les deux nombres par la même puissance de dix pour rendre le diviseur entier.'],
          demonstration: `${shown(0)} ÷ ${shown(1)} = ${result}. Le quotient ne change pas lorsque les deux nombres sont multipliés par le même facteur non nul.`,
          feedback: 'Vérifie que tu as multiplié les deux nombres par la même puissance de dix, puis contrôle la division.' };
      }
      return { exact, expression: `${shown(0)} ${op} ${shown(1)}`, board: 'place-value', explanation: `Alignons les virgules de ${shown(0)} et ${shown(1)} : chaque chiffre garde sa valeur de position. Nous effectuons ${shown(0)} ${op} ${shown(1)} colonne par colonne.`, question: `Quel résultat exact obtient-on pour ${shown(0)} ${op} ${shown(1)} ?`, expected: result, verifyExplanation, hints: ['Aligne les virgules et complète mentalement les colonnes manquantes.', 'Effectue le calcul sans déplacer la virgule : les rangs décimaux sont déjà alignés.'], demonstration: `${shown(0)} ${op} ${shown(1)} = ${result}. La virgule sépare les unités des dixièmes.`, feedback: 'Vérifie les rangs après la virgule, puis refais le calcul colonne par colonne.' };
    }
    case 'decimal-comparison': {
      if (v.length !== 2) throw new Error('two_operands_required'); const a=decimal(0), b=decimal(1); const cmp=compare(a,b); const sign=cmp<0?'<':cmp>0?'>':'=';
      return { exact:rational(BigInt(cmp)), expression:`${shown(0)} ? ${shown(1)}`, board:'place-value', explanation:`Comparons ${shown(0)} et ${shown(1)} rang par rang. Les unités sont d'abord comparées, puis les dixièmes et les centièmes.`, question:`Quel signe convient entre ${shown(0)} et ${shown(1)} : <, > ou = ?`, expected:sign, verifyExplanation:`La comparaison est confirmée par le premier rang où les chiffres diffèrent : ${shown(0)} ${sign} ${shown(1)}.`, hints:['Ajoute des zéros à droite si les écritures n’ont pas le même nombre de chiffres décimaux.','Compare les chiffres dans le même rang après avoir égalisé les rangs.'], demonstration:`${shown(0)} ${sign} ${shown(1)}. La comparaison commence au rang de plus grande valeur.`, feedback:'Compare les chiffres dans le même rang, en commençant par les unités.' };
    }
    case 'decimal-number-line': {
      if(v.length!==1) throw new Error('one_value_required'); const a=decimal(0);
      const integer=a.numerator/a.denominator;
      return { exact:a, expression:`Placer ${shown(0)} sur la droite`, board:'number-line', explanation:`Repérons ${shown(0)} entre les deux entiers qui l’encadrent, puis partageons l’intervalle selon ses chiffres après la virgule.`, question:`Entre quels deux entiers consécutifs se place ${shown(0)} ?`, expected:`${integer},${integer+1n}`, verifyExplanation:`Le point est bien entre ${integer} et ${integer+1n}; ses dixièmes et centièmes précisent sa position dans cet intervalle.`, hints:['La partie entière indique l’intervalle entre deux entiers consécutifs.','Regarde ensuite les dixièmes puis les centièmes pour préciser la graduation.'], demonstration:`${shown(0)} se place après ${integer} et avant ${integer+1n}.`, feedback:'Repère d’abord la partie entière, puis partage l’intervalle en dixièmes.' };
    }
    case 'fraction-to-decimal': {
      if(v.length!==2) throw new Error('numerator_and_denominator_required'); const n=BigInt(v[0]), d=BigInt(v[1]); if(d<=0n) throw new Error('positive_denominator_required'); const exact=rational(n,d);
      return { exact, expression:`${n}/${d} en écriture décimale`, board:'fraction-decimal', explanation:`Pour convertir ${n}/${d}, cherchons une fraction équivalente dont le dénominateur est une puissance de 10 lorsque cela est possible.`, question:`Quelle écriture décimale exacte correspond à ${n}/${d} ?`, expected:formatExactDecimal(exact), verifyExplanation:`La fraction convertie conserve sa valeur : ${n} ÷ ${d} donne exactement ${formatExactDecimal(exact)}.`, hints:['Cherche un nombre qui transforme le dénominateur en 10 ou 100.','Multiplie le numérateur et le dénominateur par le même nombre.'], demonstration:`${n}/${d} = ${formatExactDecimal(exact)} lorsque cette fraction possède une écriture décimale finie.`, feedback:'Une fraction décimale équivalente conserve la même valeur si haut et bas sont multipliés pareil.' };
    }
    case 'percentage-of': case 'percentage-increase': case 'percentage-decrease': {
      if(v.length!==2) throw new Error('percentage_and_quantity_required'); const p=decimal(0), q=decimal(1); const part=mul(div(p,rational(100n)),q);
      const exact=input.kind==='percentage-increase'?add(q,part):input.kind==='percentage-decrease'?sub(q,part):part;
      const verb=input.kind==='percentage-increase'?'augmentation de':input.kind==='percentage-decrease'?'réduction de':'partie correspondant à';
      const partResult=formatExactDecimal(part);
      const verifyExplanation=input.kind==='percentage-of'
        ? `Vérifions la proportion : ${formatExactDecimal(part)} représente ${shown(0)} parts sur 100 de ${shown(1)}.`
        : `La variation vaut ${formatExactDecimal(part)}; ${shown(1)} ${input.kind==='percentage-increase'?'plus':'moins'} cette variation donne ${formatExactDecimal(exact)}.`;
      return { exact, expression:input.kind==='percentage-of'?`${shown(0)} % de ${shown(1)}`:`${shown(1)} après ${verb} ${shown(0)} %`, board:'percent-bar', explanation:`${shown(0)} % signifie ${shown(0)} pour 100. Pour calculer ${verb} ${shown(0)} % de ${shown(1)}, on détermine d’abord un centième, puis ${shown(0)} parts de cette taille.`, question:`Combien vaut ${shown(0)} % de ${shown(1)} ?`, expected:partResult, verifyExplanation, hints:['Un pourcentage est une fraction dont le dénominateur est 100.','Calcule un centième de la quantité, puis multiplie par le nombre de pourcents.'], demonstration:`${shown(0)} % de ${shown(1)} = ${formatExactDecimal(part)}; le résultat final est ${formatExactDecimal(exact)}.`, feedback:'Transforme le pourcentage en fraction sur 100 et applique-la à la quantité.' };
    }
    case 'part-to-percentage': {
      if(v.length!==2) throw new Error('part_and_whole_required'); const part=decimal(0), whole=decimal(1); if(whole.numerator===0n) throw new Error('whole_cannot_be_zero'); const exact=mul(div(part,whole),rational(100n));
      return { exact, expression:`${shown(0)} sur ${shown(1)} en pourcentage`, board:'percent-bar', explanation:`Pour exprimer la proportion de ${shown(0)} dans ${shown(1)} en pourcentage, comparons la partie au tout puis ramenons ce rapport à 100.`, question:`Quel pourcentage de ${shown(1)} représente ${shown(0)} ?`, expected:`${formatExactDecimal(exact)} %`, verifyExplanation:`La totalité vaut 100 %; la part de ${shown(0)} correspond à ${formatExactDecimal(exact)} % du tout ${shown(1)}.`, hints:['Écris partie ÷ tout.', 'Multiplie le rapport obtenu par 100.'], demonstration:`${shown(0)} ÷ ${shown(1)} × 100 = ${formatExactDecimal(exact)} %.`, feedback:'Le tout représente 100 %. Compare la partie au tout avant de convertir.' };
    }
    case 'proportion-missing': case 'unit-rate': {
      if(input.kind==='unit-rate' ? v.length!==2 : v.length!==3) throw new Error(input.kind==='unit-rate'?'two_unit_rate_values_required':'three_proportional_values_required'); const a=decimal(0), b=decimal(1), c=input.kind==='unit-rate'?rational(1n):decimal(2); const exact=input.kind==='unit-rate'?div(b,a):mul(div(b,a),c);
      const unit=div(b,a);
      const verifyExplanation=input.kind==='unit-rate'
        ? `Vérifions le taux unitaire : ${formatExactDecimal(unit)} par unité multiplié par ${shown(0)} unités redonne ${shown(1)}.`
        : `Vérifions le rapport : ${formatExactDecimal(exact)} ÷ ${shown(2)} redonne ${formatExactDecimal(unit)} par unité.`;
      return { exact, expression:input.kind==='unit-rate'?`${shown(1)} ÷ ${shown(0)} pour une unité`:`${shown(0)} → ${shown(1)} ; ${shown(2)} → ?`, board:'ratio-table', explanation:input.kind==='unit-rate'?`Pour trouver le prix ou la valeur pour une unité, divisons ${shown(1)} par ${shown(0)}.`:`Dans une situation proportionnelle, le rapport entre les deux grandeurs reste constant. Passons d’abord à une unité avec ${shown(1)} ÷ ${shown(0)}, puis multiplions par ${shown(2)}.`, question:input.kind==='unit-rate'?`Quelle est la valeur pour une unité si ${shown(0)} unités valent ${shown(1)} ?`:`Quelle valeur correspond à ${shown(2)} unités si ${shown(0)} unités correspondent à ${shown(1)} ?`, expected:formatExactDecimal(exact), verifyExplanation, hints:['Trouve le coefficient ou passe d’abord à une unité.','Divise la valeur connue par son nombre d’unités, puis multiplie si nécessaire.'], demonstration:`${shown(1)} ÷ ${shown(0)} = ${formatExactDecimal(unit)}${input.kind==='unit-rate'?' par unité':`; puis × ${shown(2)} = ${formatExactDecimal(exact)}`}.`, feedback:'Vérifie que les deux grandeurs gardent le même rapport.' };
    }
    case 'decimal-place-value': {
      if(v.length!==1) throw new Error('one_value_required'); const a=decimal(0);
      return { exact:a, expression:shown(0), board:'place-value', explanation:`Dans ${shown(0)}, la position de chaque chiffre indique sa valeur : unités à gauche de la virgule, dixièmes puis centièmes à droite.`, question:`Combien de dixièmes contient l’écriture ${shown(0)} ?`, expected:formatExactDecimal(mul(a,rational(10n))), verifyExplanation:`Chaque chiffre garde son rang : ${shown(0)} correspond à ${formatExactDecimal(a)} unités et à ${formatExactDecimal(mul(a,rational(10n)))} dixièmes.`, hints:['Le premier chiffre à droite de la virgule occupe le rang des dixièmes.','Multiplie le nombre par 10 pour compter les dixièmes.'], demonstration:`${shown(0)} contient ${formatExactDecimal(mul(a,rational(10n)))} dixièmes.`, feedback:'Repère le rang du chiffre avant de donner sa valeur.' };
    }
  }
}

export function buildUnifiedNumberTask(input: NumberTaskInput): UnifiedNumberTask {
  const resolved=resolve(input); const fmt=(r:ExactRational)=>formatExactDecimal(r);
  const steps: NumberTeachingStep[]=[
    {ref:'number:intro',explanation:resolved.explanation,board:resolved.board,hints:resolved.hints,feedback:resolved.feedback,demonstration:resolved.demonstration},
    {ref:'number:checkpoint',explanation:`Résolvons maintenant : ${resolved.expression}.`,question:resolved.question,expectedAnswer:resolved.expected,board:resolved.board,hints:resolved.hints,feedback:resolved.feedback,demonstration:resolved.demonstration},
    {ref:'number:verify',explanation:resolved.verifyExplanation,board:resolved.board,hints:resolved.hints,feedback:resolved.feedback,demonstration:resolved.demonstration},
    {ref:'number:complete',explanation:`Le résultat exact est ${fmt(resolved.exact)}. ${resolved.demonstration}`,board:resolved.board,hints:resolved.hints,feedback:resolved.feedback,demonstration:resolved.demonstration},
  ];
  return {...input,expression:resolved.expression,result:fmt(resolved.exact),exactResult:resolved.exact,steps};
}

export function parseUnifiedNumberExpression(expression: string): NumberTaskInput | null {
  const s=expression.trim(); let m=s.match(/^([+-]?\d+(?:[,.]\d+)?)\s*([+−-])\s*([+-]?\d+(?:[,.]\d+)?)$/);
  if(m) return {kind:m[2]==='+'?'decimal-addition':'decimal-subtraction',values:[m[1],m[3]],expression:s.replace('-', '−')};
  m=s.match(/^([+-]?\d+(?:[,.]\d+)?)\s*([×*])\s*([+-]?\d+(?:[,.]\d+)?)$/); if(m) return {kind:'decimal-multiplication',values:[m[1],m[3]],expression:s};
  m=s.match(/^([+-]?\d+(?:[,.]\d+)?)\s*([÷/])\s*([+-]?\d+(?:[,.]\d+)?)$/); if(m) return {kind:'decimal-division',values:[m[1],m[3]],expression:s};
  m=s.match(/^([+-]?\d+(?:[,.]\d+)?)\s+après\s+(augmentation|réduction)\s+de\s+(\d+(?:[,.]\d+)?)\s*%$/i); if(m) return {kind:m[2].toLowerCase()==='augmentation'?'percentage-increase':'percentage-decrease',values:[m[3],m[1]],expression:s};
  m=s.match(/^([+-]?\d+(?:[,.]\d+)?)\s*÷\s*([+-]?\d+(?:[,.]\d+)?)\s+pour\s+une\s+unité$/i); if(m) return {kind:'unit-rate',values:[m[2],m[1]],expression:s};
  m=s.match(/^(\d+(?:[,.]\d+)?)\s*%\s*(?:de|of)\s*(\d+(?:[,.]\d+)?)$/i); if(m) return {kind:'percentage-of',values:[m[1],m[2]],expression:s};
  m=s.match(/^(\d+(?:[,.]\d+)?)\s*(?:sur|\/|out of)\s*(\d+(?:[,.]\d+)?)\s*(?:en pourcentage|%)$/i); if(m) return {kind:'part-to-percentage',values:[m[1],m[2]],expression:s};
  m=s.match(/^placer\s+(\d+(?:[,.]\d+)?)\s+sur\s+la\s+droite$/i); if(m) return {kind:'decimal-number-line',values:[m[1]],expression:s};
  m=s.match(/^(?:décomposer|decomposer|lire)\s+([+-]?\d+(?:[,.]\d+)?)$/i); if(m) return {kind:'decimal-place-value',values:[m[1]],expression:s};
  m=s.match(/^(\d+(?:[,.]\d+)?)\s*→\s*(\d+(?:[,.]\d+)?)\s*;\s*(\d+(?:[,.]\d+)?)\s*→\s*\?$/); if(m) return {kind:'proportion-missing',values:[m[1],m[2],m[3]],expression:s};
  m=s.match(/^(\d+(?:[,.]\d+)?)\s*\?\s*(\d+(?:[,.]\d+)?)$/); if(m) return {kind:'decimal-comparison',values:[m[1],m[2]],expression:s};
  m=s.match(/^(\d+)\s*\/\s*(\d+)\s+en\s+écriture\s+décimale$/i); if(m) return {kind:'fraction-to-decimal',values:[m[1],m[2]],expression:s};
  return null;
}

export function isUnifiedNumberExpression(expression: string): boolean {
  const parsed = parseUnifiedNumberExpression(expression);
  if (!parsed) return false;
  if (['decimal-addition', 'decimal-subtraction', 'decimal-multiplication', 'decimal-division', 'decimal-comparison'].includes(parsed.kind)) {
    if (!parsed.values.some(value => /[,.]\d/.test(value))) return false;
  }
  try { buildUnifiedNumberTask(parsed); return true; } catch { return false; }
}
