import type { TeachingApproach } from './adaptiveTeachingPolicy';
import type { FractionTask } from './unifiedFractionOperations';
import type { NumberTaskKind } from './unifiedNumberEngine';

/** Supplement validated content; never provide a result or change an expected answer. */
export function fractionConceptSupport(operation: FractionTask['operation'] | 'addition', approach: TeachingApproach): string {
  if (approach === 'independent') return 'Choisis une méthode, puis vérifie que le résultat représente bien la quantité cherchée.';
  switch (operation) {
    case 'addition': case 'subtraction':
      return approach === 'concrete' ? 'Imagine deux bandes de même longueur. Avant de réunir ou de retirer des parts, vérifie que les parts ont la même taille.'
        : 'Exprime les fractions dans une même unité fractionnaire avant de réunir ou de retirer les numérateurs.';
    case 'comparison':
      return approach === 'concrete' ? 'Observe les quantités coloriées dans deux bandes de même longueur, pas seulement le nombre de parts.'
        : 'Compare les valeurs pour un même tout, en utilisant des fractions équivalentes de même dénominateur.';
    case 'equivalent': case 'simplification':
      return approach === 'concrete' ? 'Imagine que tu redécoupes ou regroupes des parts égales sans changer la surface coloriée.'
        : 'Une transformation du numérateur et du dénominateur par un même facteur non nul conserve leur quotient.';
    case 'multiplication':
      return approach === 'concrete' ? 'Prendre une fraction d’une autre quantité revient à ne garder qu’une certaine part de cette quantité.'
        : 'Le produit de fractions multiplie les numérateurs et les dénominateurs respectifs. Justifie la règle par la multiplication de quotients.';
    case 'division':
      return approach === 'concrete' ? 'Cherche combien de fois la quantité qui divise tient dans la quantité de départ.'
        : 'Cherche le quotient qui, multiplié par le diviseur non nul, redonne le dividende.';
    default: return approach === 'concrete' ? 'Repère le tout, puis la taille d’une part et le nombre de parts utilisées.'
      : 'Relie la fraction à sa valeur exacte sur la droite numérique, en distinguant les entiers et les parts d’un entier.';
  }
}

export function numericConceptSupport(kind: NumberTaskKind, approach: TeachingApproach): string {
  if (approach === 'independent') return 'Choisis ta méthode et vérifie l’ordre de grandeur ou la relation entre les quantités.';
  switch (kind) {
    case 'decimal-addition': case 'decimal-subtraction':
      return approach === 'concrete' ? 'Imagine des unités découpées en dixièmes et centièmes. Réunis ou retire uniquement les parts de même taille.'
        : 'Utilise les valeurs de position : unités avec unités, dixièmes avec dixièmes, centièmes avec centièmes.';
    case 'decimal-multiplication':
      return 'Repère l’échelle de chaque facteur : multiplier les valeurs entières associées nécessite ensuite de rétablir les deux échelles.';
    case 'decimal-division':
      return 'Multiplier le dividende et le diviseur par le même facteur non nul ne change pas le quotient.';
    case 'decimal-comparison': case 'decimal-place-value': case 'decimal-number-line':
      return approach === 'concrete' ? 'Une unité contient dix dixièmes et cent centièmes. Chaque chiffre indique une quantité de parts de cette taille.'
        : 'Compare ou décompose les nombres selon leurs puissances de dix, en partant du rang de plus grande valeur.';
    case 'fraction-to-decimal': return 'Une fraction représente un quotient. Une écriture décimale finie existe lorsque ce quotient peut être exprimé exactement avec des puissances de dix au dénominateur.';
    case 'proportion-missing': case 'unit-rate': return 'Dans une situation proportionnelle, le rapport entre les deux quantités reste constant. Cherche la valeur pour une unité.';
    default: return 'Un pourcentage est une proportion rapportée à cent. Identifie la quantité de référence avant de calculer.';
  }
}
