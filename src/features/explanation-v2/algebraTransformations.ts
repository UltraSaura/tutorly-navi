export type Polynomial = { constant: number; x: number; x2: number };
export type AlgebraMode = 'substitute' | 'simplify' | 'combine-like-terms' | 'distribute' | 'expand' | 'factor';
export type AlgebraTransformation = {
  mode: AlgebraMode;
  expression: string;
  result: string;
  explanation: string;
  question: string;
  expectedAnswer: string;
  hints: [string, string];
  feedback: string;
  visualTerms: Array<{ degree: 0 | 1 | 2; coefficient: number }>;
};

const MAX = 1_000_000;
const bounded = (value: number) => {
  if (!Number.isSafeInteger(value) || Math.abs(value) > MAX) throw new Error('algebra_value_out_of_range');
  return value;
};
const zero = (): Polynomial => ({ constant: 0, x: 0, x2: 0 });
const add = (a: Polynomial, b: Polynomial): Polynomial => ({ constant: bounded(a.constant + b.constant), x: bounded(a.x + b.x), x2: bounded(a.x2 + b.x2) });
const scale = (a: Polynomial, n: number): Polynomial => ({ constant: bounded(a.constant * n), x: bounded(a.x * n), x2: bounded(a.x2 * n) });
function multiply(a: Polynomial, b: Polynomial): Polynomial {
  if (a.x2 && (b.x || b.x2) || b.x2 && a.x) throw new Error('algebra_degree_above_two_unsupported');
  return {
    constant: bounded(a.constant * b.constant),
    x: bounded(a.x * b.constant + a.constant * b.x),
    x2: bounded(a.x2 * b.constant + a.x * b.x + a.constant * b.x2),
  };
}
const startsAtom = (token?: string) => Boolean(token && (/^\d+$/.test(token) || token === 'x' || token === '('));

function parsePolynomial(source: string): Polynomial {
  const cleaned = source.toLowerCase().replace(/−/g, '-').replace(/²/g, '^2').replace(/\s+/g, '');
  const tokens = cleaned.match(/\d+|x|[()+\-*×^]/g) ?? [];
  if (!tokens.length || tokens.join('') !== cleaned) throw new Error('invalid_algebra_expression');
  let index = 0;
  const peek = () => tokens[index];
  const take = () => tokens[index++];
  const parseAtom = (): Polynomial => {
    const token = take();
    if (token === '(') {
      const value = parseSum();
      if (take() !== ')') throw new Error('unclosed_algebra_parenthesis');
      return value;
    }
    if (token === 'x') {
      const value: Polynomial = { constant: 0, x: 1, x2: 0 };
      if (peek() === '^') {
        take(); if (take() !== '2') throw new Error('unsupported_algebra_power');
        return { constant: 0, x: 0, x2: 1 };
      }
      return value;
    }
    if (/^\d+$/.test(token ?? '')) return { constant: bounded(Number(token)), x: 0, x2: 0 };
    throw new Error('invalid_algebra_atom');
  };
  const parseUnary = (): Polynomial => {
    if (peek() === '+') { take(); return parseUnary(); }
    if (peek() === '-') { take(); return scale(parseUnary(), -1); }
    return parseAtom();
  };
  const parseProduct = (): Polynomial => {
    let value = parseUnary();
    while (peek() === '*' || peek() === '×' || startsAtom(peek())) {
      if (peek() === '*' || peek() === '×') take();
      value = multiply(value, parseUnary());
    }
    return value;
  };
  const parseSum = (): Polynomial => {
    let value = parseProduct();
    while (peek() === '+' || peek() === '-') {
      const operator = take(); const right = parseProduct();
      value = add(value, operator === '-' ? scale(right, -1) : right);
    }
    return value;
  };
  const result = parseSum();
  if (index !== tokens.length) throw new Error('unexpected_algebra_token');
  return result;
}

function formatPolynomial(value: Polynomial): string {
  const terms: string[] = [];
  for (const [degree, coefficient] of [[2, value.x2], [1, value.x], [0, value.constant]] as const) {
    if (!coefficient) continue;
    const magnitude = Math.abs(coefficient);
    const variable = degree === 2 ? 'x²' : degree === 1 ? 'x' : '';
    const body = degree === 0 || magnitude !== 1 ? `${magnitude}${variable}` : variable;
    terms.push(`${coefficient < 0 ? '-' : '+'}${body}`);
  }
  if (!terms.length) return '0';
  return terms.map((term, index) => index === 0 ? (term.startsWith('-') ? `− ${term.slice(1)}` : term.slice(1)) : ` ${term.startsWith('-') ? '−' : '+'} ${term.slice(1)}`).join('');
}

function integerFactorization(value: Polynomial): string {
  const { x2: a, x: b, constant: c } = value;
  if (a === 0) throw new Error('factorization_requires_quadratic');
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) throw new Error('factorization_has_no_real_roots');
  const root = Math.sqrt(discriminant);
  if (!Number.isInteger(root) || (-b + root) % (2 * a) !== 0 || (-b - root) % (2 * a) !== 0) throw new Error('integer_factorization_not_supported');
  const roots = [(-b + root) / (2 * a), (-b - root) / (2 * a)].sort((left, right) => left - right);
  const [first, second] = roots;
  const factor = (rootValue: number) => rootValue < 0 ? `(x + ${Math.abs(rootValue)})` : `(x − ${rootValue})`;
  return `${a === 1 ? '' : `${a} · `}${factor(first)}${factor(second)}`;
}

/** Parses a bounded polynomial over integer coefficients, then validates every returned transformation deterministically. */
export function buildAlgebraTransformation(input: { mode: AlgebraMode; expression: string; substitutionValue?: number }): AlgebraTransformation {
  const source = input.expression.trim();
  if (source.length < 1 || source.length > 100) throw new Error('invalid_algebra_expression');
  const parsed = parsePolynomial(source);
  let result: string;
  let explanation: string;
  let question: string;
  let expectedAnswer: string;
  if (input.mode === 'substitute') {
    const x = input.substitutionValue;
    if (!Number.isSafeInteger(x) || Math.abs(x!) > 100) throw new Error('invalid_substitution_value');
    const value = parsed.x2 * x! * x! + parsed.x * x! + parsed.constant;
    result = String(bounded(value)); expectedAnswer = result;
    explanation = `Remplaçons chaque x par ${x}. Calculons les termes obtenus, puis additionnons leurs valeurs : la lettre représente la même quantité partout.`;
    question = `Quelle valeur obtient-on pour ${source} lorsque x = ${x} ?`;
  } else if (input.mode === 'factor') {
    const expanded = formatPolynomial(parsed);
    result = integerFactorization(parsed); expectedAnswer = result;
    const check = parsePolynomial(result.replace(/·/g, '*'));
    if (formatPolynomial(check) !== expanded) throw new Error('factorization_verification_failed');
    explanation = `Cherchons deux facteurs dont le produit redonne chaque terme de ${source}. Vérifions en développant les parenthèses.`;
    question = `Quelle factorisation entière donne exactement ${source} ?`;
  } else {
    result = formatPolynomial(parsed); expectedAnswer = result;
    explanation = input.mode === 'distribute' || input.mode === 'expand'
      ? `La multiplication devant une parenthèse s'applique à chacun de ses termes. Après distribution, regroupons seulement les termes de même degré.`
      : `Les termes en x², les termes en x et les nombres constants forment des groupes distincts. Seuls les termes du même groupe peuvent être additionnés.`;
    question = input.mode === 'distribute' || input.mode === 'expand'
      ? `Après distribution et réduction, quelle expression équivalente obtient-on à partir de ${source} ?`
      : `Après regroupement des termes de même degré dans ${source}, quelle expression réduite obtient-on ?`;
  }
  const visualTerms = ([{ degree: 2 as const, coefficient: parsed.x2 }, { degree: 1 as const, coefficient: parsed.x }, { degree: 0 as const, coefficient: parsed.constant }]).filter(item => item.coefficient !== 0);
  return { mode: input.mode, expression: source, result, explanation, question, expectedAnswer, hints: ['Repère séparément les termes en x², les termes en x et les constantes.', 'Vérifie l’expression obtenue en remplaçant x par une valeur simple dans les deux écritures.'], feedback: 'Chaque transformation doit conserver la même valeur pour toute valeur de x.', visualTerms };
}

export function evaluatePolynomial(expression: string, x: number) {
  if (!Number.isSafeInteger(x) || Math.abs(x) > 100) throw new Error('invalid_substitution_value');
  const polynomial = parsePolynomial(expression);
  return bounded(polynomial.x2 * x * x + polynomial.x * x + polynomial.constant);
}

export function verifyEquivalentExpressions(left: string, right: string) {
  const a = parsePolynomial(left); const b = parsePolynomial(right);
  return a.constant === b.constant && a.x === b.x && a.x2 === b.x2;
}


/** Accept reordered reduced terms or reordered integer linear factors, not
 * merely any equivalent expression: the requested transformation matters. */
export function gradeAlgebraTransformation(raw: string, task: AlgebraTransformation): boolean {
  const clean = (text: string) => text.trim().toLowerCase().replace(/\s+/g,'').replace(/−/g,'-').replace(/²/g,'^2').replace(/·/g,'*');
  const answer = clean(raw);
  if (!answer || answer.length > 100) return false;
  if (task.mode === 'substitute') return /^[+-]?\d+$/.test(answer) && Number(answer) === Number(task.expectedAnswer);
  try {
    if (!verifyEquivalentExpressions(answer, task.result.replace(/·/g,'*'))) return false;
    if (task.mode === 'factor') {
      // The supported factorization engine produces a constant times two monic linear factors.
      return /^[+-]?(?:\d+\*?)?\(x[+-]\d+\)\*?\(x[+-]\d+\)$/.test(answer);
    }
    const terms = answer.match(/[+-]?[^+-]+/g) ?? [];
    const degrees = new Set<number>();
    for (const term of terms) {
      if (!/^[+-]?(?:\d+|\d*x(?:\^2)?)$/.test(term)) return false;
      const degree = term.includes('^2') ? 2 : term.includes('x') ? 1 : 0;
      if (degrees.has(degree) || (term !== '0' && /^[+-]?0(?:x(?:\^2)?)?$/.test(term))) return false;
      degrees.add(degree);
    }
    return terms.length > 0;
  } catch { return false; }
}

export function algebraAnswerFeedback(raw: string, task: AlgebraTransformation): string {
  if (task.mode === 'substitute') return 'Remplace chaque occurrence de x par la valeur donnée, effectue les multiplications avant les additions, puis vérifie le calcul.';
  try {
    if (verifyEquivalentExpressions(raw.replace(/·/g,'*'), task.result.replace(/·/g,'*'))) return task.mode === 'factor' ? 'Ta réponse conserve la valeur, mais la consigne demande un produit de facteurs. Cherche les parenthèses dont le développement redonne cette expression.' : 'Ta réponse conserve la valeur, mais il reste à développer et regrouper les termes de même degré selon la consigne.';
  } catch { return 'Vérifie l’écriture : utilise x, des nombres, les signes et des parenthèses équilibrées.'; }
  if (task.mode === 'factor') return 'Développe les facteurs proposés et compare chaque coefficient avec l’expression de départ.';
  if (task.mode === 'expand' || task.mode === 'distribute') return 'Vérifie que chaque terme de la parenthèse est multiplié par le facteur extérieur. Puis regroupe les termes de même degré.';
  return 'Compare séparément les coefficients de x², de x et les constantes. Seuls les termes de même degré peuvent être regroupés.';
}
