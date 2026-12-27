/** Default to the September–August school calendar. Teachers can select a different start year. */
export function currentSchoolStartYear(date = new Date()): number {
  return date.getFullYear() - (date.getMonth() < 8 ? 1 : 0);
}

export function formatSchoolYear(startYear: number): string {
  return `${startYear}-${startYear + 1}`;
}

export function schoolYearChoices(date = new Date()) {
  // The existing server contract accepts consecutive years in the 2000s.
  const current = Math.min(2098, Math.max(2000, currentSchoolStartYear(date)));
  const first = Math.max(2000, current - 3);
  const last = Math.min(2098, current + 3);
  return {
    current,
    years: Array.from({ length: last - first + 1 }, (_, index) => first + index),
  };
}
