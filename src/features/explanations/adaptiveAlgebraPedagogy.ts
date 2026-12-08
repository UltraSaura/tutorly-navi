import type { TeachingApproach } from './adaptiveTeachingPolicy';

export function algebraConceptSupport(kind: string | undefined, mode: string | undefined, approach: TeachingApproach): string | null {
  const concrete = approach === 'concrete';
  if (kind === 'algebra-tiles') return concrete ? 'Une tuile x représente toujours la même quantité inconnue. Les petits carrés représentent des unités.' : 'Distingue le coefficient de x et le terme constant.';
  if (kind === 'equation-decomposition' || (kind === 'linear-relation' && mode === 'equation')) return concrete ? 'Imagine une balance équilibrée : ajoute ou retire la même quantité sur chaque plateau pour conserver l’équilibre.' : 'Chaque transformation doit conserver l’ensemble des solutions. Une division exige un diviseur non nul. Vérifie la solution dans l’équation initiale.';
  if (kind === 'linear-relation' && mode === 'inequality') return concrete ? 'Sur une droite graduée, les nombres augmentent vers la droite. Multiplier deux nombres par un même nombre négatif renverse leur ordre : par exemple 2 < 5 mais −2 > −5.' : 'Additionner une même quantité conserve l’ordre. Multiplier ou diviser les deux membres par un nombre négatif inverse le sens de l’inégalité.';
  if (kind === 'linear-relation' && mode === 'system') return concrete ? 'Une solution doit respecter les deux conditions à la fois. Vérifie les deux égalités avec le même couple de valeurs.' : 'Cherche les valeurs communes aux deux équations par élimination ou substitution. Distingue les systèmes compatibles et incompatibles.';
  if (kind === 'algebra-transformation') {
    if (mode === 'substitute') return 'Chaque occurrence de la même lettre doit être remplacée par la même valeur.';
    if (mode === 'factor') return concrete ? 'Cherche un produit qui redonne exactement la somme de départ lorsqu’on le développe.' : 'Vérifie la factorisation par développement et comparaison des coefficients.';
    if (mode === 'distribute' || mode === 'expand') return concrete ? 'Imagine des groupes : le facteur extérieur multiplie chacune des quantités dans la parenthèse.' : 'Applique la distributivité à chaque terme, puis réduis uniquement les termes de même degré.';
    return concrete ? 'Regroupe les tuiles de même nature : les unités avec les unités, les x avec les x.' : 'Réunis les monômes de même degré sans changer la valeur du polynôme.';
  }
  return null;
}
