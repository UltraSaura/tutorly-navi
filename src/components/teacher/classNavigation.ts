import type { ClassWithStats } from '@/types/teacher';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function sortedClasses<T extends Pick<ClassWithStats, 'name' | 'school_year' | 'id'>>(classes: readonly T[]): T[] {
  return [...classes].sort((a, b) => collator.compare(a.name, b.name) ||
    (b.school_year ?? '').localeCompare(a.school_year ?? '') || a.id.localeCompare(b.id));
}

export function matchesClassSearch(item: Pick<ClassWithStats, 'name' | 'school_year' | 'level_code'>, search: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
  const term = normalize(search.trim());
  return !term || normalize([item.name, item.school_year, item.level_code].filter(Boolean).join(' ')).includes(term);
}
