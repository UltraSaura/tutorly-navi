import type { TeachingApproach } from './adaptiveTeachingPolicy';

export function graphConceptSupport(kind: string | undefined, approach: TeachingApproach): string | null {
  const concrete = approach === 'concrete';
  if (kind === 'linear-function') return concrete
    ? 'Imagine un déplacement sur le quadrillage : pars du point où la droite coupe l’axe vertical. Avance d’une unité vers la droite et observe de combien la hauteur change.'
    : 'Dans f(x) = ax + b, b = f(0) et f(x+1) − f(x) = a. Compare le tableau de valeurs, l’équation et la droite pour justifier ces relations.';
  if (kind === 'quadratic-function') return concrete
    ? 'Modifie un seul paramètre à la fois. Observe le sommet et le sens d’ouverture de la parabole avant de modifier un autre paramètre.'
    : 'Dans f(x) = a(x−h)²+k, avec a non nul, le sommet est (h ; k). Les racines sont les abscisses des intersections avec l’axe horizontal, si elles existent.';
  if (kind === 'line-fit') return concrete
    ? 'Les points sont des mesures. Déplace la droite et observe les écarts verticaux entre chaque point et la droite au même x.'
    : 'Un résidu est la valeur observée moins la valeur prédite au même x. Compare la somme des carrés des résidus pour évaluer les ajustements.';
  if (kind === 'coordinate-plane') return concrete
    ? 'Pars de l’origine. Déplace-toi horizontalement selon la première coordonnée, puis verticalement selon la deuxième.'
    : 'Un point (x ; y) est repéré par son abscisse et son ordonnée dans cet ordre.';
  return null;
}
