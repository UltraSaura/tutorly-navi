import { describe, expect, it } from 'vitest';
import { sortedClasses, matchesClassSearch } from './classNavigation';

describe('teacher class navigation', () => {
  const classes = [
    { id: 'a', name: 'CM2 B', school_year: '2026-2027', level_code: 'cm2' },
    { id: 'b', name: 'CM1 A', school_year: '2026-2027', level_code: 'cm1' },
    { id: 'c', name: 'CM2 B', school_year: '2025-2026', level_code: 'cm2' },
    { id: 'd', name: 'École 10', school_year: '2026-2027', level_code: 'cm2' },
    { id: 'e', name: 'École 2', school_year: '2026-2027', level_code: 'cm2' },
  ];
  it('sorts by natural class name, then latest year without mutating results', () => {
    expect(sortedClasses(classes).map(item => item.id)).toEqual(['b','a','c','e','d']);
    expect(classes[0].id).toBe('a');
  });
  it('finds a class by case/accent-insensitive name, level or year', () => {
    expect(classes.filter(item => matchesClassSearch(item, 'ecole')).map(item => item.id)).toEqual(['d','e']);
    expect(classes.filter(item => matchesClassSearch(item, '2025-2026')).map(item => item.id)).toEqual(['c']);
    expect(matchesClassSearch(classes[0], ' CM2 ')).toBe(true);
    expect(matchesClassSearch(classes[0], '  ')).toBe(true);
  });
});
