export type VisualRequirement = 'required' | 'preferred' | 'optional';

export type VisualPolicy = {
  requirement: VisualRequirement;
  suggestedKinds: string[];
  reason: string;
};

const GEOMETRY_KINDS = ['angle', 'triangle', 'rectangle', 'circle', 'polygon', 'symmetry', 'coordinate_plane', 'reference_grid', 'geometric_solid', 'solid_section', 'diagram'];

const REQUIRED: Array<{ pattern: RegExp; kinds: string[]; reason: string }> = [
  { pattern: /repérage.*(?:espace|grille|quadrillage)|quadrillage.*repérage|tableau à double entrée/i, kinds: ['reference_grid'], reason: 'Les lettres et les nombres du quadrillage doivent être visibles pour permettre le repérage.' },
  { pattern: /diagramme en barres|histogramme|graphique en ligne|courbe de données/i, kinds: ['bar_chart', 'line_chart'], reason: 'Les catégories et les valeurs doivent être visibles dans le graphique.' },
  { pattern: /nombre(?:s)?[\s-]+d[ée]cimal(?:e|es)?|d[ée]cimaux|decimal/i, kinds: ['number_line', 'rectangle'], reason: 'La valeur de position décimale doit être montrée sur une droite graduée ou dans un modèle rectangulaire complet.' },
  { pattern: /heure exacte|lire l'heure|lire une heure|horloge|aiguille|minutes? sur une horloge/i, kinds: ['clock'], reason: "La lecture d'une horloge dépend de la position des aiguilles." },
  { pattern: /fraction|numérateur|dénominateur|parts? égales?|partie(?:s)?[- ]tout/i, kinds: ['fraction_bar', 'fraction_circle'], reason: 'La relation partie/tout doit être visible.' },
  { pattern: /droite graduée|ligne numérique|position(?:ner|nement)? .*nombre|repérer un nombre/i, kinds: ['number_line'], reason: 'La position et les écarts doivent être visibles.' },
  { pattern: /angle|symétri|coordonnée|repère cartésien|triangle|rectangle|carré|losange|cercle|polygone|figures? planes?|solide|géométri|périmètre|aire|sommet|côtés?|rayon|diamètre|segment|perpendiculaire|parallèle/i, kinds: GEOMETRY_KINDS, reason: 'La propriété géométrique doit être montrée par une figure.' },
  { pattern: /conversion|convertir|unités? de durée|durée.*unités?|unités?.*(?:seconde|minute|heure|jour)|(?:60|24|100|1000)\s*(?:secondes?|minutes?|heures?|jours?|ans?)/i, kinds: ['unit_conversion', 'timeline'], reason: 'La relation entre unités ou facteurs doit être visible.' },
];

/**
 * A concept can legitimately touch several required domains (e.g. a rectangle's
 * perimeter converted from cm to m). Every matching domain is required-visual,
 * and any kind belonging to one of the matching domains satisfies the policy.
 */
export function determineVisualRequirement(concept: { title?: unknown; content?: unknown; representation?: unknown }): VisualPolicy {
  const text = [concept.title, concept.content, concept.representation].filter((value) => typeof value === 'string').join(' ');
  const matches = REQUIRED.filter((entry) => entry.pattern.test(text));
  if (matches.length > 0) {
    return {
      requirement: 'required',
      suggestedKinds: [...new Set(matches.flatMap((m) => m.kinds))],
      reason: matches.map((m) => m.reason).join(' '),
    };
  }
  if (/mesur|comparer|ordre|processus|étapes?|relation|évolution/i.test(text)) {
    return { requirement: 'preferred', suggestedKinds: ['measurement', 'comparison', 'sequence', 'diagram'], reason: 'Une représentation peut clarifier cette idée, mais une explication précise peut suffire.' };
  }
  return { requirement: 'optional', suggestedKinds: [], reason: 'Une explication en prose est suffisante si elle reste claire.' };
}

export function isSupportedVisualKind(kind: unknown): boolean {
  return typeof kind === 'string' && ['clock','timeline','number_line','fraction_bar','fraction_circle','triangle','rectangle','circle','polygon','angle','symmetry','coordinate_plane','reference_grid','bar_chart','line_chart','geometric_solid','solid_section','measurement','unit_conversion','groups','comparison','part_whole','table','equation','diagram','sequence'].includes(kind);
}
