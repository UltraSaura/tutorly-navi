import type { TeachingApproach } from './adaptiveTeachingPolicy';
import type { GeometryTaskKind } from './unifiedGeometryEngine';

export function geometryConceptSupport(kind: GeometryTaskKind, approach: TeachingApproach): string {
  if (approach === 'independent') return 'Identifie les hypothèses, choisis une propriété et vérifie ta conclusion.';
  const concrete = approach === 'concrete';
  switch (kind) {
    case 'polygon-area': case 'composite-area':
      return concrete ? 'Imagine des carrés unités qui recouvrent la surface sans trou ni chevauchement.' : 'Décompose la surface en régions sans chevauchement. La somme de leurs aires conserve l’aire totale.';
    case 'perimeter':
      return 'Suis le contour de la figure et additionne les longueurs des côtés, sans compter la surface intérieure.';
    case 'prism-volume':
      return concrete ? 'Imagine des couches de cubes identiques. Compte les cubes d’une couche puis le nombre de couches.' : 'Relie le volume à l’aire de la base et à la hauteur perpendiculaire.';
    case 'reflect-axis':
      return concrete ? 'Imagine un pli le long de l’axe : chaque point doit se superposer à son image.' : 'Vérifie que l’axe est la médiatrice du segment joignant chaque point à son image.';
    case 'pythagoras': case 'pythagoras-converse':
      return 'Repère le plus long côté. Distingue les hypothèses du théorème de celles de sa réciproque avant de comparer les carrés.';
    case 'thales': case 'thales-converse':
      return 'Vérifie les alignements, l’ordre des points et les hypothèses de parallélisme ou de proportionnalité avant de conclure.';
    case 'angle':
      return 'Observe l’ouverture entre les deux demi-droites au sommet, indépendamment de leur longueur.';
    case 'distance':
      return concrete ? 'Repère les deux extrémités du segment et observe sa longueur lorsque tu déplaces un point.' : 'Identifie les écarts horizontal et vertical. Choisis une méthode adaptée aux hypothèses de la figure.';
    default:
      return concrete ? 'Observe les éléments de la figure. Modifie un élément à la fois et repère ce qui change.' : 'Identifie les données, puis distingue les propriétés démontrées de celles que le dessin suggère.';
  }
}
