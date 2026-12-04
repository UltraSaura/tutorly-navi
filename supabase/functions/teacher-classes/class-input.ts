export function parseClassInput(body: Record<string, unknown>) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const country_code = typeof body.country_code === 'string' ? body.country_code.trim().toLowerCase() : '';
  const level_code = typeof body.level_code === 'string' ? body.level_code.trim().toLowerCase() : '';
  const subject_id = typeof body.subject_id === 'string' ? body.subject_id.trim() : null;
  const generalistPrimary = country_code === 'fr' && ['cp', 'ce1', 'ce2', 'cm1', 'cm2'].includes(level_code);
  const school_year = typeof body.school_year === 'string' ? body.school_year.trim() : '';

  if (!name || name.length > 100 || !/^[a-z]{2}$/.test(country_code)) return null;
  if (!/^[a-z0-9-]{1,24}$/.test(level_code)) return null;
  if (!generalistPrimary && (!subject_id || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(subject_id))) return null;
  if (subject_id && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(subject_id)) return null;
  if (!/^20\d{2}-20\d{2}$/.test(school_year)) return null;
  if (Number(school_year.slice(5)) !== Number(school_year.slice(0, 4)) + 1) return null;

  return { name, country_code, level_code, subject_id, school_year };
}
