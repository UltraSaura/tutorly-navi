import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mocks.from } }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'teacher' } }) }));

import { classSubject, isGeneralistPrimary, loadTeacherCountries, loadTeacherLevels, loadTeacherSubjects } from './useTeacherClassCurriculum';

function query(data: unknown, error: unknown = null) {
  const response = Promise.resolve({ data, error });
  const chain = { select: vi.fn(), order: vi.fn(), ilike: vi.fn(), eq: vi.fn(), limit: vi.fn(), then: response.then.bind(response) };
  for (const method of [chain.select, chain.order, chain.ilike, chain.eq, chain.limit]) method.mockReturnValue(chain);
  return chain;
}

beforeEach(() => mocks.from.mockReset());
describe('teacher class curriculum', () => {
  it.each(['cp','ce1','ce2','cm1','cm2'])('uses all subjects at French %s', level => {
    expect(isGeneralistPrimary('FR', level)).toBe(true);
    expect(classSubject('fr', level, 'old-subject')).toBeNull();
  });
  it('keeps secondary classes and other countries subject-specific', () => {
    expect(isGeneralistPrimary('fr', '6eme')).toBe(false);
    expect(isGeneralistPrimary('ca', 'cm2')).toBe(false);
    expect(classSubject('fr', '6eme', 'math')).toBe('math');
  });
  it('loads actual countries without requiring objectives', async () => {
    mocks.from.mockReturnValue(query([{ code: 'FR', name: 'France' }, { code: 'CA', name: 'Canada' }]));
    expect(await loadTeacherCountries()).toEqual([{ id: 'fr', name: 'France' }, { id: 'ca', name: 'Canada' }]);
    expect(mocks.from).toHaveBeenCalledWith('countries');
  });
  it('loads country-scoped levels preserving stored codes and removing exact duplicates', async () => {
    const rows = query([{ level_code: 'CM2', level_name: 'CM2' }, { level_code: 'cm2', level_name: 'CM2' }, { level_code: '6eme', level_name: '6ème' }]);
    mocks.from.mockReturnValue(rows);
    expect(await loadTeacherLevels('fr')).toEqual([{ id: 'cm2', label: 'CM2' }, { id: '6eme', label: '6ème' }]);
    expect(rows.ilike).toHaveBeenCalledWith('country_code', 'fr');
  });
  it('loads only active subjects with objectives at the selected level', async () => {
    const subjects = query([{ id: 'math', name: 'Mathematics' }, { id: 'history', name: 'History' }]);
    const math = query([{ id: 'objective' }]);
    const history = query([]);
    mocks.from.mockReturnValueOnce(subjects).mockReturnValueOnce(math).mockReturnValueOnce(history);
    expect(await loadTeacherSubjects('fr','6eme')).toEqual([{ id: 'math', label: 'Mathematics' }]);
    expect(subjects.eq).toHaveBeenCalledWith('is_active', true);
    expect(math.eq).toHaveBeenCalledWith('subject_id_uuid','math');
    expect(math.ilike).toHaveBeenCalledWith('level','6eme');
    expect(math.limit).toHaveBeenCalledWith(1);
  });
  it('throws request failures for retry instead of caching an empty curriculum', async () => {
    const error = new Error('profile restored during request');
    mocks.from.mockReturnValueOnce(query(null, error)).mockReturnValueOnce(query([{ code:'FR', name:'France' }]));
    await expect(loadTeacherCountries()).rejects.toBe(error);
    await expect(loadTeacherCountries()).resolves.toEqual([{ id:'fr', name:'France' }]);
  });
});
