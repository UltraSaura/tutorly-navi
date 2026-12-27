import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PedagogicalVisual, VISUAL_KINDS } from '@/components/learning/PedagogicalVisual';

type VisualBlock = {
  id: string;
  type: 'visual';
  title: string;
  content: string;
  visual: { kind: string; purpose?: string; alt_text?: string; data: Record<string, unknown> };
  showText?: boolean;
};

const presets: Array<{ id: string; kind: string; title: string; data: Record<string, unknown> }> = [
  { id: 'grid-coordinates', kind: 'coordinate_plane', title: 'Repère gradué', data: { minX: -5, maxX: 5, minY: -5, maxY: 5, x_axis_label: 'x', y_axis_label: 'y', canvas_background: 'math_grid' } },
  { id: 'grid-letters', kind: 'reference_grid', title: 'Grille lettres et nombres', data: { rows: ['A', 'B', 'C', 'D'], columns: ['1', '2', '3', '4'], cells: [{ row: 'B', column: '3', label: 'A' }] } },
  { id: 'number-line', kind: 'number_line', title: 'Droite graduée', data: { min: 0, max: 10, step: 1, value: 4 } },
  { id: 'bar-chart', kind: 'bar_chart', title: 'Diagramme en barres', data: { labels: ['Lundi', 'Mardi', 'Mercredi'], values: [2, 4, 3], title: 'Exemple de diagramme' } },
  { id: 'line-chart', kind: 'line_chart', title: 'Graphique en lignes', data: { labels: ['1', '2', '3', '4'], values: [2, 4, 3, 5], title: 'Exemple de graphique' } },
  { id: 'fraction-bar', kind: 'fraction_bar', title: 'Bande de fraction', data: { numerator: 1, denominator: 4 } },
  { id: 'fraction-circle', kind: 'fraction_circle', title: 'Disque de fraction', data: { numerator: 1, denominator: 4 } },
  { id: 'clock', kind: 'clock', title: 'Horloge', data: { hour: 3, minute: 15 } },
  { id: 'timeline', kind: 'timeline', title: 'Frise chronologique', data: { units: ['Début', 'Milieu', 'Fin'] } },
  { id: 'triangle', kind: 'triangle', title: 'Triangle ABC', data: { shape: 'triangle', vertices: [{ x: 60, y: 150, label: 'A' }, { x: 150, y: 30, label: 'B' }, { x: 240, y: 150, label: 'C' }] } },
  { id: 'rectangle', kind: 'rectangle', title: 'Rectangle ABCD', data: { shape: 'rectangle', vertices: [{ x: 60, y: 40, label: 'A' }, { x: 240, y: 40, label: 'B' }, { x: 240, y: 150, label: 'C' }, { x: 60, y: 150, label: 'D' }] } },
  { id: 'circle', kind: 'circle', title: 'Cercle avec centre', data: { center: { x: 150, y: 90, label: 'O' }, radius: 50, radiusEnd: { x: 200, y: 90, label: 'A' } } },
  { id: 'angle', kind: 'angle', title: 'Angle droit', data: { vertex: { x: 100, y: 130, label: 'O' }, rays: [{ x: 100, y: 35, label: 'A' }, { x: 200, y: 130, label: 'B' }], degrees: 90, rightAngle: true } },
  { id: 'symmetry', kind: 'symmetry', title: 'Figure et symétrique', data: { axis: { x: 150 }, grid: { width: 8, height: 8 }, figure: [{ x: 60, y: 60 }, { x: 90, y: 30 }, { x: 110, y: 70 }], symmetric_figure: [{ x: 240, y: 60 }, { x: 210, y: 30 }, { x: 190, y: 70 }] } },
  { id: 'polygon', kind: 'polygon', title: 'Polygone ABC', data: { shape: 'triangle', vertices: [{ x: 60, y: 150, label: 'A' }, { x: 150, y: 30, label: 'B' }, { x: 240, y: 150, label: 'C' }] } },
  { id: 'geometric-solid', kind: 'geometric_solid', title: 'Solide géométrique', data: { solidType: 'cube', dimensions: { edge: 4 } } },
  { id: 'solid-section', kind: 'solid_section', title: 'Section d’un solide', data: { solidType: 'cube', dimensions: { edge: 4 } } },
  { id: 'unit-conversion', kind: 'unit_conversion', title: 'Conversion d’unités', data: { from: 'm', to: 'cm', factor: 100 } },
  { id: 'measurement', kind: 'measurement', title: 'Mesure', data: { items: [{ label: '1 m = 100 cm' }] } },
  { id: 'groups', kind: 'groups', title: 'Groupes égaux', data: { groups: [{ label: 'Groupe', count: 3 }] } },
  { id: 'comparison', kind: 'comparison', title: 'Comparer des nombres', data: { items: [{ label: '3' }, { label: '5' }] } },
  { id: 'part-whole', kind: 'part_whole', title: 'Parties et tout', data: { items: [{ label: 'Partie' }, { label: 'Tout' }] } },
  { id: 'table', kind: 'table', title: 'Tableau de valeurs', data: { items: [{ label: 'Entrée' }, { label: 'Sortie' }] } },
  { id: 'equation', kind: 'equation', title: 'Égalité mathématique', data: { text: '3 + 2 = 5' } },
  { id: 'diagram', kind: 'diagram', title: 'Schéma géométrique', data: { points: [{ x: 45, y: 120, label: 'A' }, { x: 150, y: 50, label: 'B' }], segments: [{ from: 'A', to: 'B' }] } },
  { id: 'sequence', kind: 'sequence', title: 'Suite de nombres', data: { items: [{ label: '1' }, { label: '2' }, { label: '3' }] } },
  { id: 'blank-coordinate-plane', kind: 'coordinate_plane', title: 'Repère sur page blanche', data: { minX: -5, maxX: 5, minY: -5, maxY: 5, x_axis_label: 'x', y_axis_label: 'y', canvas_background: 'blank' } },
];

const list = (value: string) => value.split(',').map((part) => part.trim()).filter(Boolean);
const visualNames: Record<string, string> = {
  coordinate_plane: 'Repère gradué', reference_grid: 'Grille de repérage', number_line: 'Droite graduée',
  bar_chart: 'Diagramme en barres', line_chart: 'Graphique en lignes', fraction_bar: 'Bande de fraction',
  fraction_circle: 'Disque de fraction', triangle: 'Triangle', rectangle: 'Rectangle', circle: 'Cercle',
  polygon: 'Polygone', angle: 'Angle', symmetry: 'Symétrie', diagram: 'Schéma', clock: 'Horloge', timeline: 'Frise',
};

function makeBlock(kind: string, title: string, data: Record<string, unknown>): VisualBlock {
  return { id: `teacher-visual-${crypto.randomUUID()}`, type: 'visual', title,
    content: 'Observe le visuel et utilise ses repères pour comprendre la notion.',
    visual: { kind, purpose: 'Représentation ajoutée par l’enseignant.', alt_text: `${visualNames[kind] ?? kind} : ${title}`, data } };
}

export function TeacherLessonVisualGallery({
  blocks, onInsert, onUpdate, onRemove, isEnglish,
}: {
  blocks: unknown[];
  onInsert: (block: VisualBlock) => void;
  onUpdate: (index: number, block: VisualBlock) => void;
  onRemove: (index: number) => void;
  isEnglish: boolean;
}) {
  const [selectedId, setSelectedId] = useState(presets[0].id);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const selectedPreset = presets.find((preset) => preset.id === selectedId) ?? presets[0];
  const [title, setTitle] = useState(selectedPreset.title);
  const [data, setData] = useState<Record<string, unknown>>(structuredClone(selectedPreset.data));
  const savedVisuals = useMemo(() => blocks.flatMap((block, index) => {
    if (!block || typeof block !== 'object' || !('visual' in block)) return [];
    const record = block as Record<string, unknown>;
    const visual = record.visual;
    if (!visual || typeof visual !== 'object') return [];
    return [{ index, block: record as unknown as VisualBlock }];
  }), [blocks]);

  const choosePreset = (preset: typeof presets[number]) => {
    setSelectedId(preset.id); setTitle(preset.title); setData(structuredClone(preset.data)); setEditingIndex(null);
  };
  const loadExisting = (index: number, block: VisualBlock) => {
    const matching = presets.find((preset) => preset.kind === block.visual.kind);
    setSelectedId(matching?.id ?? presets[0].id); setTitle(block.title);
    setData(structuredClone(block.visual.data ?? matching?.data ?? {})); setEditingIndex(index);
  };
  const setField = (field: string, value: unknown) => setData((current) => ({ ...current, [field]: value }));
  const updateList = (field: 'labels' | 'values', value: string) => setField(field, list(value).map((part) => field === 'values' ? Number(part) : part));
  const currentBlock = makeBlock(selectedPreset.kind, title.trim() || selectedPreset.title, data);
  const apply = () => {
    const next = makeBlock(selectedPreset.kind, title.trim() || selectedPreset.title, data);
    if (editingIndex === null) onInsert(next); else onUpdate(editingIndex, { ...savedVisuals.find((entry) => entry.index === editingIndex)?.block, ...next, id: savedVisuals.find((entry) => entry.index === editingIndex)?.block.id ?? next.id });
    setEditingIndex(null);
  };
  const en = isEnglish;

  return <section className="space-y-4 rounded-xl border p-4" aria-label={en ? 'Visual gallery' : 'Galerie de visuels'}>
    <div><h3 className="text-lg font-semibold">{en ? 'Add a visual' : 'Ajouter un nouveau visuel'}</h3><p className="text-sm text-muted-foreground">{en ? 'Choose a ready-made graph or figure, preview it, then adjust its settings before inserting it.' : 'Choisissez un graphique ou une figure déjà préparés, prévisualisez-les, puis réglez-les avant de les insérer.'}</p></div>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{presets.map((preset) => <button key={preset.id} type="button" onClick={() => choosePreset(preset)} className={`rounded-lg border p-3 text-left transition-colors ${selectedId === preset.id ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted/50'}`} aria-pressed={selectedId === preset.id}><span className="block font-medium">{en ? (preset.id === 'grid-coordinates' ? 'Graduated coordinate plane' : preset.id === 'grid-letters' ? 'Letter and number grid' : preset.id === 'number-line' ? 'Number line' : preset.id === 'bar-chart' ? 'Bar chart' : preset.id === 'line-chart' ? 'Line graph' : preset.id === 'fraction-bar' ? 'Fraction bar' : preset.id === 'triangle' ? 'Triangle ABC' : preset.id === 'rectangle' ? 'Rectangle ABCD' : preset.id === 'circle' ? 'Circle with centre' : preset.id === 'angle' ? 'Right angle' : 'Blank coordinate plane') : preset.title}</span><span className="mt-2 block h-24 overflow-hidden rounded bg-white p-1"><PedagogicalVisual block={makeBlock(preset.kind, preset.title, preset.data)} /></span></button>)}</div>
    <Card><CardContent className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3"><h4 className="font-semibold">{en ? 'Adjust selected visual' : 'Personnaliser le visuel choisi'}</h4>
        <label className="block space-y-1 text-sm"><span>{en ? 'Visual title' : 'Titre du visuel'}</span><Input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        {(selectedPreset.kind === 'coordinate_plane') && <div className="grid grid-cols-2 gap-2">{(['minX', 'maxX', 'minY', 'maxY'] as const).map((field) => <label key={field} className="space-y-1 text-sm"><span>{field}</span><Input type="number" value={Number(data[field] ?? 0)} onChange={(event) => setField(field, Number(event.target.value))} /></label>)}<label className="col-span-2 space-y-1 text-sm"><span>{en ? 'Background' : 'Fond'}</span><select className="w-full rounded-md border bg-background px-3 py-2" value={String(data.canvas_background ?? 'math_grid')} onChange={(event) => setField('canvas_background', event.target.value)}><option value="math_grid">{en ? 'Mathematical grid' : 'Repère mathématique gradué'}</option><option value="blank">{en ? 'Blank page' : 'Page blanche'}</option></select></label><div className="col-span-2 grid grid-cols-2 gap-2"><label className="space-y-1 text-sm"><span>{en ? 'Horizontal axis label' : 'Axe horizontal'}</span><Input value={String(data.x_axis_label ?? 'x')} onChange={(event) => setField('x_axis_label', event.target.value)} /></label><label className="space-y-1 text-sm"><span>{en ? 'Vertical axis label' : 'Axe vertical'}</span><Input value={String(data.y_axis_label ?? 'y')} onChange={(event) => setField('y_axis_label', event.target.value)} /></label></div></div>}
        {selectedPreset.kind === 'reference_grid' && <div className="grid gap-2"><label className="space-y-1 text-sm"><span>{en ? 'Row letters (left)' : 'Lettres des lignes (à gauche)'}</span><Input value={(Array.isArray(data.rows) ? data.rows : []).join(', ')} onChange={(event) => setField('rows', list(event.target.value))} /></label><label className="space-y-1 text-sm"><span>{en ? 'Column numbers (top)' : 'Nombres des colonnes (en haut)'}</span><Input value={(Array.isArray(data.columns) ? data.columns : []).join(', ')} onChange={(event) => setField('columns', list(event.target.value))} /></label></div>}
        {selectedPreset.kind === 'number_line' && <div className="grid grid-cols-2 gap-2">{(['min', 'max', 'step', 'value'] as const).map((field) => <label key={field} className="space-y-1 text-sm"><span>{field}</span><Input type="number" value={Number(data[field] ?? 0)} onChange={(event) => setField(field, Number(event.target.value))} /></label>)}</div>}
        {(selectedPreset.kind === 'bar_chart' || selectedPreset.kind === 'line_chart') && <div className="grid gap-2"><label className="space-y-1 text-sm"><span>{en ? 'Categories, separated by commas' : 'Catégories, séparées par des virgules'}</span><Input value={(Array.isArray(data.labels) ? data.labels : []).join(', ')} onChange={(event) => updateList('labels', event.target.value)} /></label><label className="space-y-1 text-sm"><span>{en ? 'Values, separated by commas' : 'Valeurs, séparées par des virgules'}</span><Input value={(Array.isArray(data.values) ? data.values : []).join(', ')} onChange={(event) => updateList('values', event.target.value)} /></label></div>}
        {(selectedPreset.kind === 'fraction_bar' || selectedPreset.kind === 'fraction_circle') && <div className="grid grid-cols-2 gap-2">{(['numerator', 'denominator'] as const).map((field) => <label key={field} className="space-y-1 text-sm"><span>{en ? (field === 'numerator' ? 'Numerator' : 'Denominator') : (field === 'numerator' ? 'Numérateur' : 'Dénominateur')}</span><Input type="number" min="1" value={Number(data[field] ?? 1)} onChange={(event) => setField(field, Math.max(1, Number(event.target.value)))} /></label>)}</div>}
        {!['coordinate_plane', 'reference_grid', 'number_line', 'bar_chart', 'line_chart', 'fraction_bar', 'fraction_circle'].includes(selectedPreset.kind) && <label className="block space-y-1 text-sm"><span>{en ? 'Figure labels' : 'Lettres des points'}</span><Input value={selectedPreset.kind === 'angle' ? [String((data.vertex as Record<string, unknown> | undefined)?.label ?? 'O'), ...(Array.isArray(data.rays) ? data.rays.map((ray) => String((ray as Record<string, unknown>).label ?? '')) : [])].filter(Boolean).join(', ') : Array.isArray(data.vertices) ? data.vertices.map((vertex) => String((vertex as Record<string, unknown>).label ?? '')).join(', ') : String(((data.center as Record<string, unknown> | undefined)?.label ?? 'O'))} onChange={(event) => { const labels = list(event.target.value); if (selectedPreset.kind === 'angle') { const vertex = { ...(data.vertex as Record<string, unknown> ?? {}), label: labels[0] ?? 'O' }; const oldRays = Array.isArray(data.rays) ? data.rays as Array<Record<string, unknown>> : []; setData((current) => ({ ...current, vertex, rays: oldRays.map((ray, index) => ({ ...ray, label: labels[index + 1] ?? String.fromCharCode(65 + index) })) })); } else if (Array.isArray(data.vertices)) setField('vertices', (data.vertices as Array<Record<string, unknown>>).map((vertex, index) => ({ ...vertex, label: labels[index] ?? '' }))); else if (data.center) setField('center', { ...(data.center as Record<string, unknown>), label: labels[0] ?? 'O' }); }} /></label>}
        <Button onClick={apply}>{editingIndex === null ? (en ? 'Insert visual into lesson' : 'Insérer le visuel dans la leçon') : (en ? 'Save visual changes' : 'Enregistrer les modifications du visuel')}</Button>
      </div>
      <div><h4 className="mb-2 font-semibold">{en ? 'Preview' : 'Aperçu'}</h4><div className="min-h-48 rounded-lg border bg-white p-2"><PedagogicalVisual block={currentBlock} /></div></div>
    </CardContent></Card>
    {savedVisuals.length > 0 && <div className="space-y-2"><h4 className="font-semibold">{en ? 'Visuals already in this lesson level' : 'Visuels déjà présents dans ce niveau'}</h4>{savedVisuals.map(({ index, block }) => <div key={`${block.id}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><span className="font-medium">{block.title || visualNames[block.visual.kind] || block.visual.kind}</span><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => loadExisting(index, block)}>{en ? 'Modify' : 'Modifier'}</Button><Button size="sm" variant="outline" onClick={() => onRemove(index)}>{en ? 'Remove' : 'Retirer'}</Button></div></div>)}</div>}
  </section>;
}
