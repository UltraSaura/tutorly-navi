export const existingMathActivityExamples = ['algebra:tiles', 'equation:3x+5=20', 'function:y=2x+1', 'graph:fit', 'coordinate:(3,2)'] as const;
export const existingMathActivitySamples: Record<string, unknown> = {
  'algebra:tiles': { schemaVersion: 1, id: 'phase7-algebra-tiles', kind: 'algebra-tiles', title: 'Construire 3x + 2', prompt: 'Une tuile x représente une quantité inconnue et un carré représente une unité.', schoolLevel: '5e', target: { x: 3, units: 2 }, transfer: { x: 2, units: 5 } },
  'equation:3x+5=20': { schemaVersion: 1, id: 'phase7-equation', kind: 'equation-decomposition', title: 'Résoudre 3x + 5 = 20', prompt: 'Pour conserver l’égalité, la même opération agit sur ses deux membres.', schoolLevel: '4e', a: 3, b: 5, c: 20, d: 0, transfer: { a: 2, b: 3, c: 15, d: 0 } },
  'function:y=2x+1': { schemaVersion: 1, id: 'phase7-linear-function', kind: 'linear-function', title: 'Relier y = 2x + 1 à sa droite', prompt: 'Le nombre 1 fixe l’ordonnée à l’origine et le coefficient 2 décrit la variation.', schoolLevel: '3e', target: { m: 2, b: 1 }, transfer: { m: -1, b: 2 } },
  'graph:fit': { schemaVersion: 1, id: 'phase7-line-fit', kind: 'line-fit', title: 'Ajuster un modèle aux données', prompt: 'Compare les observations aux valeurs prévues par la droite.', schoolLevel: '2nde', points: [{ x: -3, y: -2.7 }, { x: -1, y: 0.1 }, { x: 1, y: 1.8 }, { x: 3, y: 4.8 }] },
  'coordinate:(3,2)': { schemaVersion: 1, id: 'phase7-coordinate', kind: 'coordinate-plane', title: 'Placer le point (3 ; 2)', prompt: 'Lis d’abord l’abscisse, puis l’ordonnée.', schoolLevel: '6e', target: { x: 3, y: 2 }, transfer: { x: -2, y: 1 } },
};
export const isExistingMathActivityExpression = (value: string) => Object.hasOwn(existingMathActivitySamples, value.trim());
