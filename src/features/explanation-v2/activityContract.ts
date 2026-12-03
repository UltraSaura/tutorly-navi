import { z } from 'zod';
const unitFraction = z.object({
  n: z.number().int().min(0).max(12),
  d: z.number().int().min(1).max(12),
}).refine(v => v.n <= v.d, { message: 'Numerator must not exceed denominator', path: ['n'] });
const transferFraction = z.object({
  n: z.number().int().min(0).max(12), d: z.number().int().min(1).max(12),
}).refine(v => v.n <= v.d, { message: 'Transfer numerator cannot exceed denominator', path: ['n'] });
const common = {
  schemaVersion: z.literal(1),
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(120),
  prompt: z.string().min(1).max(400),
  schoolLevel: z.enum(['CE1', 'CE2', 'CM1', 'CM2', '6e', '5e', '4e', '3e', '2nde', '1re', 'terminale']).optional(),
  /** Curriculum objectives actually assessed by this activity, when supplied by the lesson author. */
  objective_ids: z.array(z.string().uuid()).max(8).optional(),
};
const fraction = z.object({
  ...common,
  kind: z.literal('fraction-bar'),
  left: unitFraction,
  right: unitFraction,
  targetDenominator: z.number().int().min(2).max(12),
  transfer: z.object({ left: transferFraction, right: transferFraction, targetDenominator: z.number().int().min(2).max(12) }).optional(),
}).superRefine((v, ctx) => {
  if (v.targetDenominator !== v.left.d || v.targetDenominator % v.right.d !== 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['targetDenominator'], message: 'MVP requires left denominator = target and divisible right denominator' });
  }
  if (v.transfer && (v.transfer.targetDenominator !== v.transfer.left.d || v.transfer.targetDenominator % v.transfer.right.d !== 0)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['transfer', 'targetDenominator'], message: 'Transfer fractions must use a valid common denominator' });
  }
});
/** A student constructs a fraction by selecting the required number of equal parts. */
const fractionSelect = z.object({
  ...common,
  kind: z.literal('fraction-select'),
  target: z.object({
    n: z.number().int().min(0).max(12),
    d: z.number().int().min(2).max(12),
  }).refine(v => v.n <= v.d, { message: 'Selected numerator cannot exceed denominator', path: ['n'] }),
  transfer: z.object({ n: z.number().int().min(0).max(12), d: z.number().int().min(2).max(12) })
    .refine(v => v.n <= v.d, { message: 'Transfer numerator cannot exceed denominator', path: ['n'] }).optional(),
});
const coordinate = z.object({
  ...common,
  kind: z.literal('coordinate-plane'),
  target: z.object({ x: z.number().int().min(-5).max(5), y: z.number().int().min(-5).max(5) }),
  transfer: z.object({ x: z.number().int().min(-5).max(5), y: z.number().int().min(-5).max(5) }).optional(),
});
const algebraTiles = z.object({
  ...common,
  kind: z.literal('algebra-tiles'),
  target: z.object({ x: z.number().int().min(0).max(4), units: z.number().int().min(0).max(6) })
    .refine(v => v.x + v.units > 0, { message: 'Expression cannot be empty', path: ['x'] }),
  transfer: z.object({ x: z.number().int().min(0).max(4), units: z.number().int().min(0).max(6) })
    .refine(v => v.x + v.units > 0, { message: 'Transfer expression cannot be empty', path: ['x'] }).optional(),
});
const algebraTransformation = z.object({
  ...common,
  kind: z.literal('algebra-transformation'),
  mode: z.enum(['substitute', 'simplify', 'combine-like-terms', 'distribute', 'expand', 'factor']),
  expression: z.string().min(1).max(100),
  substitutionValue: z.number().int().min(-100).max(100).optional(),
}).superRefine((value, ctx) => {
  if (value.mode === 'substitute' && value.substitutionValue === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['substitutionValue'], message: 'Substitution requires an integer value for x' });
  }
});
const linearRelation = z.object({
  ...common,
  kind: z.literal('linear-relation'),
  mode: z.enum(['equation', 'inequality', 'system']),
  expression: z.string().min(3).max(140),
});
const linearFunction = z.object({
  ...common,
  kind: z.literal('linear-function'),
  target: z.object({ m: z.number().int().min(-3).max(3), b: z.number().int().min(-3).max(3) })
    .refine(v => Math.abs(v.m + v.b) <= 5, { message: 'Second handle must fit on graph', path: ['b'] }),
  transfer: z.object({ m: z.number().int().min(-3).max(3), b: z.number().int().min(-3).max(3) })
    .refine(v => Math.abs(v.m + v.b) <= 5, { message: 'Transfer handle must fit on graph', path: ['b'] }).optional(),
  comparisonLine: z.object({ m: z.number().int().min(-3).max(3), b: z.number().int().min(-3).max(3) }).optional(),
});
const quadraticFunction = z.object({
  ...common,
  kind: z.literal('quadratic-function'),
  target: z.object({ a: z.number().int().min(-2).max(2), h: z.number().int().min(-4).max(4), k: z.number().int().min(-4).max(4) })
    .refine(value => value.a !== 0, { message: 'A quadratic function needs a non-zero squared-term coefficient', path: ['a'] }),
});
const lineFit = z.object({
  ...common,
  kind: z.literal('line-fit'),
  points: z.array(z.object({
    x: z.number().int().min(-4).max(4),
    y: z.number().min(-5).max(5),
  })).min(3).max(8).refine(points => new Set(points.map(p => p.x)).size === points.length,
    'Data points must have distinct x values'),
  interpretation: z.object({ examplePointIndex: z.number().int().min(0).max(7), questionPointIndex: z.number().int().min(0).max(7) }).optional(),
}).superRefine((v, ctx) => {
  const meanX = v.points.reduce((a, p) => a + p.x, 0) / v.points.length;
  const meanY = v.points.reduce((a, p) => a + p.y, 0) / v.points.length;
  const denominator = v.points.reduce((a, p) => a + (p.x - meanX) ** 2, 0);
  const m = v.points.reduce((a, p) => a + (p.x - meanX) * (p.y - meanY), 0) / denominator;
  const b = meanY - m * meanX;
  if (!(Number.isFinite(m) && Number.isFinite(b) && m >= -3 && m <= 3 && b >= -3 && b <= 3)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['points'], message: 'Best-fit line must be within interactive controls' });
  }
  if (v.interpretation && (v.interpretation.examplePointIndex >= v.points.length || v.interpretation.questionPointIndex >= v.points.length || v.interpretation.examplePointIndex === v.interpretation.questionPointIndex)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['interpretation'], message: 'Interpretation points must be distinct valid point indexes' });
  }
});
/** Unique-solution bounded linear equations, including negative coefficients and rational answers. */
const equationDecomposition = z.object({
  ...common,
  kind: z.literal('equation-decomposition'),
  a: z.number().int().min(-8).max(8),
  b: z.number().int().min(-20).max(20),
  c: z.number().int().min(-20).max(20),
  d: z.number().int().min(-8).max(8).optional(),
  transfer: z.object({ a: z.number().int().min(-8).max(8), b: z.number().int().min(-20).max(20), c: z.number().int().min(-20).max(20), d: z.number().int().min(-8).max(8).optional() }).optional(),
}).superRefine((v, ctx) => {
  if (v.a === (v.d ?? 0)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['a'], message: 'Equation must have a unique solution' });
  if (v.transfer && v.transfer.a === (v.transfer.d ?? 0)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['transfer', 'a'], message: 'Transfer equation must have a unique solution' });
});

/** Versioned geometry input is deliberately bounded; all expected results are recomputed by the shared deterministic engine. */
const geometryPoint = z.object({ x: z.number().int().min(-20).max(20), y: z.number().int().min(-20).max(20) });
const geometryInteraction = z.object({
  ...common,
  kind: z.literal('geometry-interaction'),
  task: z.enum(['distance','angle','classify-triangle','classify-quadrilateral','line-relation','circle-diameter','circle-radius','perimeter','polygon-area','composite-area','circle-circumference','circle-area','prism-volume','prism-surface-area','reflect-axis','central-symmetry','translate','rotate-quarter-turn','homothety','pythagoras','pythagoras-converse','thales','thales-converse','right-triangle-trigonometry','similarity-ratio','net-face-count','coordinate-proof','proof-step','construction-check']),
  points: z.array(geometryPoint).max(8),
  dimensions: z.array(z.number().positive().max(10000)).max(3).optional(),
  axisX: z.number().int().min(-20).max(20).optional(),
  vector: geometryPoint.optional(),
  center: geometryPoint.optional(),
  scale: z.number().positive().max(10).optional(),
  ratio: z.number().positive().max(100).optional(),
  relation: z.enum(['sin','cos','tan']).optional(),
  angleVertexIndex: z.number().int().min(0).max(2).optional(),
  claim: z.enum(['collinear','parallel','perpendicular','equal-distance','right-triangle']).optional(),
  accessiblePrompt: z.string().min(1).max(400),
  authoredHints: z.array(z.string().min(1).max(300)).max(4).optional(),
  authoredRemediation: z.object({ incorrect: z.string().min(1).max(400), afterRepeatedErrors: z.string().min(1).max(600) }).optional(),
});

export const InteractiveActivitySchema = z.union([fraction, coordinate, fractionSelect, algebraTiles, algebraTransformation, linearRelation, linearFunction, quadraticFunction, lineFit, equationDecomposition, geometryInteraction]);
export type GeometryInteractionSpec = {
  schemaVersion: 1; id: string; title: string; prompt: string; schoolLevel?: string; objective_ids?: string[];
  kind: 'geometry-interaction'; task: import('@/features/explanations/unifiedGeometryEngine').GeometryTaskKind;
  points: Array<{x:number;y:number}>; dimensions?:number[]; axisX?:number; vector?:{x:number;y:number}; center?:{x:number;y:number};
  scale?:number; ratio?:number; relation?:'sin'|'cos'|'tan'; angleVertexIndex?:number; claim?:'collinear'|'parallel'|'perpendicular'|'equal-distance'|'right-triangle'; accessiblePrompt:string;
  authoredHints?:string[]; authoredRemediation?:{incorrect:string;afterRepeatedErrors:string};
};
export type InteractiveActivitySpec = z.infer<typeof InteractiveActivitySchema> | GeometryInteractionSpec;
export type ActivityProgress = {
  phase: number;
  input: string;
  selectedParts?: number[];
  tileCounts?: { x: number; units: number };
  slope?: number;
  intercept?: number;
  x: number;
  y: number;
  attempts: number;
  hintsUsed: number;
  phaseHints: number;
  completed: boolean;
  feedback: string;
  correct: boolean | null;
  /** Has the learner used guided or worked-solution assistance? */
  assisted?: boolean;
  /** Separate mode and transfer evidence; kept with activity progress across mode switches. */
  learningEvidence?: {
    exposure: boolean;
    guidedCompleted: boolean;
    assisted: boolean;
    independent: boolean;
    transfer: boolean;
    disclosedItems: string[];
    transferAttempts: number;
    transferHintsUsed: number;
  };
  /** Mode-scoped equation state and historical assessment evidence. */
  equationModes?: {
    guidedCompleted: boolean;
    soloCompleted: boolean;
    soloAttempts: number;
    soloHintsUsed: number;
    independentEvidence: boolean;
    assistedEvidence: boolean;
    soloFeedback: string;
    soloCorrect: boolean | null;
    guidedFeedback: string;
    guidedCorrect: boolean | null;
    soloPhase?: 'original' | 'transfer';
    soloBaseCompleted?: boolean;
    soloTransferAttempts?: number;
    soloTransferHintsUsed?: number;
  };
};
export const initialActivityProgress = (): ActivityProgress => ({
  phase: 0, input: '', selectedParts: [], x: 0, y: 0, attempts: 0, hintsUsed: 0, phaseHints: 0, completed: false, feedback: '', correct: null,
});

export const initialLearningEvidence = (): NonNullable<ActivityProgress['learningEvidence']> => ({
  exposure: false, guidedCompleted: false, assisted: false, independent: false, transfer: false, disclosedItems: [], transferAttempts: 0, transferHintsUsed: 0,
});

export function learningEvidence(p: ActivityProgress) {
  return { ...initialLearningEvidence(), ...p.learningEvidence };
}

export function discloseLearningItem(p: ActivityProgress, item: string) {
  const evidence = learningEvidence(p);
  return { ...evidence, disclosedItems: evidence.disclosedItems.includes(item) ? evidence.disclosedItems : [...evidence.disclosedItems, item] };
}
