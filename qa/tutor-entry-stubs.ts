type Query = {
  select: (...args: unknown[]) => Query;
  eq: (...args: unknown[]) => Query;
  lte: (...args: unknown[]) => Query;
  in: (...args: unknown[]) => Query;
  limit: (...args: unknown[]) => Query;
  order: (...args: unknown[]) => Query;
  gte: (...args: unknown[]) => Query;
  single: () => Query;
  maybeSingle: () => Query;
  then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => Promise<unknown>;
};

type QaWindow = Window & { __tutorEntryTelemetry: { tables: string[]; providerCalls: number } };
const telemetry = (window as QaWindow).__tutorEntryTelemetry ||= { tables: [], providerCalls: 0 };

export const supabase = {
  from(table: string): Query {
    telemetry.tables.push(table);
    const same = () => query;
    const query: Query = {
      select: same, eq: same, lte: same, in: same, limit: same, order: same, gte: same,
      single: same, maybeSingle: same,
      then: (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject),
    };
    return query;
  },
  functions: {
    async invoke() {
      telemetry.providerCalls += 1;
      return { data: null, error: new Error('Provider invocation is forbidden in this QA fixture') };
    },
  },
};

export const useLanguage = () => ({
  language: 'fr',
  t: (key: string) => ({
    'exercises.explanation.modal_title': 'Explication',
    'exercise.showExplanation': "Afficher l'explication",
    'exercise.answer': 'Ta réponse',
    'exercise.incorrect': 'Réponse incorrecte',
    'exercise.tryAgain': 'Réessayer',
    'common.submit': 'Valider',
  }[key] || key),
});

export const useInterfaceTranslation = () => (value: string) => value;
export const useLearner = () => ({ user: { id: 'provider-free-qa-learner' }, learnerId: 'provider-free-qa-learner' });
export const useFamilyProfile = () => ({ activeProfile: { id: 'provider-free-qa-learner' }, children: [], selection: null, isFamily: false, loading: false });
export const useUserCurriculumProfile = () => ({ profile: { countryCode: 'fr', levelCode: 'cm1' }, isLoading: false });
export const useActiveSchoolLevel = () => ({ activeLevel: 'cm1', source: 'student_profile' });
export const useUserContext = () => ({ userContext: { country: 'France', student_level: 'CM1', user_type: 'student' } });
export const useAdmin = () => ({ selectedModelId: null });
