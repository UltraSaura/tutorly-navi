import { beforeEach, describe, expect, it, vi } from "vitest";
const supabaseMocks = vi.hoisted(() => ({ from: vi.fn(), invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: supabaseMocks.from,
    functions: { invoke: supabaseMocks.invoke },
  },
}));
import {
  __smartLearningResourcesTest,
  extractLearningContext,
  parseAiSkillExtraction,
  rankLearningRecommendations,
  resolveArithmeticCurriculumMatchForHomework,
} from "./smartLearningResources";
import {
  getSmartLearningResourcesCopy,
  getVisibleLearningResources,
} from "@/components/learning/smartLearningResourcesCopy";
import type { CurriculumSkillMatch, LearningResourceRecommendation } from "@/types/smart-learning";
import { currentSchoolYear } from "@/features/explanations/unifiedArtifactCurriculum";

const recommendation = (
  id: string,
  type: LearningResourceRecommendation["type"],
  matchScore: number,
): LearningResourceRecommendation => ({
  id,
  type,
  title: id,
  skillTags: ["fractions"],
  keywords: ["fractions"],
  matchScore,
  matchReasons: ["Fractions"],
});

const skillMatch = (overrides: Partial<CurriculumSkillMatch>): CurriculumSkillMatch => ({
  subject: "math",
  skillTag: "math:addition",
  keywords: ["addition", "add", "sum"],
  confidence: 0.9,
  studentFriendlyLabel: "Addition",
  source: "homework",
  ...overrides,
});

describe("smart learning resources", () => {
  beforeEach(() => {
    supabaseMocks.invoke.mockReset();
    supabaseMocks.from.mockImplementation((table: string) => {
      const dataByTable: Record<string, unknown[]> = {
        curriculum_applicability: [{
          id: 'fr-cm1-math-current', edition_id: 'fr-math-current', level: 'CM1', subject: 'mathematiques',
          school_year: currentSchoolYear(new Date()), status: 'en_vigueur', valid_from: '2020-09-01', valid_until: null,
        }],
        curriculum_edition: [{
          id: 'fr-math-current', subject: 'mathematiques', subject_id: 'math-subject-id', status: 'active',
          cycle: 'Cycle 3', bo_url: 'https://www.education.gouv.fr/bo/2025/Hebdo16/MENE2504620A',
        }],
        topics: [{
          id: 'fr-cm1-operations', name: 'Les quatre opérations', description: null, keywords: [],
          curriculum_country_code: 'fr', curriculum_level_code: 'cm1', curriculum_subject_id: 'math-subject-id',
          curriculum_domain_id: null, curriculum_subdomain_id: null,
          category: { subject: { slug: 'mathematiques' } },
        }],
        topic_objective_links: [
          { topic_id: 'fr-cm1-operations', objective_id: 'division' },
          { topic_id: 'fr-cm1-operations', objective_id: 'decimal-multiplication' },
          { topic_id: 'fr-cm1-operations', objective_id: 'integer-multiplication' },
          { topic_id: 'fr-cm1-operations', objective_id: 'parentheses' },
          { topic_id: 'fr-cm1-operations', objective_id: 'decimal-add-subtract' },
          { topic_id: 'fr-cm1-operations', objective_id: 'estimate' },
        ],
        objectives: [
          { id: 'division', level: 'cm1', text: 'Poser et effectuer des divisions euclidiennes avec un diviseur à un chiffre', domain: null, subdomain: 'Division', subject_id: 'math-subject-id', domain_id: null, subdomain_id: null, skill_id: null, keywords: [] },
          { id: 'decimal-multiplication', level: 'cm1', text: "Poser et effectuer des multiplications d'un nombre décimal par un nombre entier inférieur à 10", domain: null, subdomain: 'Multiplication décimale', subject_id: 'math-subject-id', domain_id: null, subdomain_id: null, skill_id: null, keywords: [] },
          { id: 'integer-multiplication', level: 'cm1', text: 'Poser et effectuer des multiplications de deux nombres entiers', domain: null, subdomain: 'Multiplication', subject_id: null, subject_id_uuid: 'math-subject-id', domain_id: null, subdomain_id: null, skill_id: null, keywords: [] },
          { id: 'parentheses', level: 'cm1', text: 'Savoir effectuer un calcul contenant des parenthèses', domain: null, subdomain: 'Calcul', subject_id: 'math-subject-id', domain_id: null, subdomain_id: null, skill_id: null, keywords: [] },
          { id: 'decimal-add-subtract', level: 'cm1', text: 'Poser en colonnes et effectuer des additions et des soustractions de nombres décimaux', domain: null, subdomain: 'Décimaux', subject_id: 'math-subject-id', domain_id: null, subdomain_id: null, skill_id: null, keywords: [] },
          { id: 'estimate', level: 'cm1', text: 'Estimer le résultat d’une opération', domain: null, subdomain: 'Calcul', subject_id: 'math-subject-id', domain_id: null, subdomain_id: null, skill_id: null, keywords: [] },
        ],
      };
      // The test double models PostgREST's fluent thenable query builder.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const query: any = {
        select: () => query,
        eq: () => query,
        lte: () => query,
        limit: () => query,
        in: () => query,
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => Promise.resolve({ data: dataByTable[table] || [], error: null }).then(resolve, reject),
      };
      return query;
    });
  });

  it("parses and validates JSON-only AI extraction output", () => {
    const parsed = parseAiSkillExtraction(JSON.stringify({
      primary: {
        subject: "math",
        domain: "Numbers",
        subdomain: "Fractions",
        topic: "Adding fractions",
        skillTag: "fractions:add",
        keywords: ["fractions", "denominator"],
        confidence: 0.82,
        studentFriendlyLabel: "adding fractions",
        reason: "matched terms",
      },
      secondary: [
        {
          topic: "Equivalent fractions",
          skillTag: "fractions:equivalent",
          keywords: ["equivalent"],
          confidence: 0.4,
          studentFriendlyLabel: "equivalent fractions",
        },
      ],
    }));

    expect(parsed?.primary.skillTag).toBe("fractions:add");
    expect(parsed?.primary.confidence).toBe(0.82);
    expect(parsed?.secondary).toHaveLength(1);
  });

  it("falls back cleanly when AI extraction JSON is invalid", () => {
    expect(parseAiSkillExtraction("This is not JSON")).toBeNull();
    expect(parseAiSkillExtraction('{"primary":{"topic":"Fractions"}}')).toBeNull();
  });

  it("ranks recommendations with caps for videos, quizzes, and practice", () => {
    const ranked = rankLearningRecommendations([
      recommendation("video-low", "video", 0.2),
      recommendation("video-high", "video", 0.9),
      recommendation("video-mid", "video", 0.7),
      recommendation("quiz-high", "quiz", 0.8),
      recommendation("quiz-mid", "quiz", 0.6),
      recommendation("quiz-low", "quiz", 0.3),
      recommendation("practice", "practice", 0.5),
    ]);

    expect(ranked.map((item) => item.id)).toEqual([
      "video-high",
      "video-mid",
      "quiz-high",
      "quiz-mid",
    ]);
  });

  it("keeps homework copy localized and child-safe", () => {
    expect(getSmartLearningResourcesCopy("en", "homework").title).toBe("To help you");
    expect(getSmartLearningResourcesCopy("fr", "homework").detectedTopic).toBe("Sujets trouvés");
    expect(getSmartLearningResourcesCopy("en", "homework").empty).toBe(
      "No matching videos or quizzes yet. Try a quick practice question instead."
    );
    expect(getSmartLearningResourcesCopy("fr", "homework").empty).toBe(
      "Aucune vidéo ni aucun quiz correspondant pour le moment. Essaie plutôt un petit exercice."
    );
    expect(getVisibleLearningResources([])).toEqual([]);

    const copy = Object.values(getSmartLearningResourcesCopy("en", "homework")).join(" ");
    expect(copy).not.toContain("{");
    expect(copy).not.toContain("skillTag");
    expect(copy).not.toContain("confidence");
  });

  it("does not treat fraction resources as relevant for addition or subtraction", () => {
    const additionScore = __smartLearningResourcesTest.bestRelevantResourceScore({
      skillMatches: [skillMatch({ skillTag: "math:addition", keywords: ["addition", "add", "sum"] })],
      skillTags: ["fractions", "denominator"],
      keywords: ["Introduction aux Fractions", "fraction", "denominator"],
      language: "fr",
      preferredLanguage: "fr",
      gradeLevel: "ce1",
      preferredGradeLevel: "ce1",
    });

    const subtractionScore = __smartLearningResourcesTest.bestRelevantResourceScore({
      skillMatches: [skillMatch({ skillTag: "math:subtraction", keywords: ["subtraction", "minus", "difference"] })],
      skillTags: ["fractions", "denominator"],
      keywords: ["Fractions quiz", "fraction", "denominator"],
      language: "en",
      preferredLanguage: "en",
      gradeLevel: "grade-2",
      preferredGradeLevel: "grade-2",
    });

    expect(additionScore.hasStrongRelevance).toBe(false);
    expect(additionScore.score).toBe(0);
    expect(subtractionScore.hasStrongRelevance).toBe(false);
    expect(subtractionScore.score).toBe(0);
  });

  it("does not treat addition resources as relevant for fractions", () => {
    const score = __smartLearningResourcesTest.bestRelevantResourceScore({
      skillMatches: [skillMatch({
        skillTag: "math:fractions",
        keywords: ["fraction", "denominator"],
        studentFriendlyLabel: "Fractions",
      })],
      skillTags: ["addition", "sum"],
      keywords: ["Addition within 20", "add", "sum"],
      language: "en",
      preferredLanguage: "en",
      gradeLevel: "grade-2",
      preferredGradeLevel: "grade-2",
    });

    expect(score.hasStrongRelevance).toBe(false);
    expect(score.score).toBe(0);
  });

  it("does not allow language or grade match alone to make resources eligible", () => {
    const score = __smartLearningResourcesTest.bestRelevantResourceScore({
      skillMatches: [skillMatch({ keywords: ["addition"] })],
      skillTags: ["geometry"],
      keywords: ["Shapes and angles"],
      language: "fr",
      preferredLanguage: "fr",
      gradeLevel: "ce1",
      preferredGradeLevel: "ce1",
    });

    expect(score.hasStrongRelevance).toBe(false);
    expect(score.score).toBe(0);
  });

  it("does not count generic keyword overlap as meaningful relevance", () => {
    const score = __smartLearningResourcesTest.bestRelevantResourceScore({
      skillMatches: [skillMatch({ keywords: ["math", "exercise", "numbers", "answer"] })],
      skillTags: ["math", "exercise"],
      keywords: ["Math exercise", "Solve the problem", "Answer the question"],
    });

    expect(score.hasStrongRelevance).toBe(false);
    expect(score.score).toBe(0);
  });

  it("keeps exact topic and objective matches eligible", () => {
    const topicScore = __smartLearningResourcesTest.bestRelevantResourceScore({
      skillMatches: [skillMatch({ topicId: "topic-addition", keywords: ["addition"] })],
      topicId: "topic-addition",
      skillTags: [],
      keywords: ["Practice"],
    });

    const objectiveScore = __smartLearningResourcesTest.bestRelevantResourceScore({
      skillMatches: [skillMatch({ objectiveId: "objective-addition", keywords: ["addition"] })],
      objectiveId: "objective-addition",
      skillTags: [],
      keywords: ["Practice"],
    });

    expect(topicScore.hasStrongRelevance).toBe(true);
    expect(topicScore.score).toBeGreaterThanOrEqual(0.4);
    expect(objectiveScore.hasStrongRelevance).toBe(true);
    expect(objectiveScore.score).toBeGreaterThanOrEqual(0.4);
  });

  it("filters irrelevant videos and quizzes out of final ranking", () => {
    const ranked = rankLearningRecommendations([
      recommendation("fraction-video", "video", 0),
      recommendation("fraction-quiz", "quiz", 0.1),
      recommendation("addition-video", "video", 0.45),
      recommendation("addition-quiz", "quiz", 0.4),
      recommendation("practice", "practice", 0.5),
    ]);

    expect(ranked.map((item) => item.id)).toEqual(["addition-video", "addition-quiz", "practice"]);
  });

  it("extracts plain addition from the homework prompt before AI or curriculum fallback", async () => {
    const matches = await extractLearningContext({
      source: "homework",
      subject: "math",
      title: "Introduction aux Fractions",
      text: [
        "Label: Exercice",
        "Kind: calculation",
        "Prompt: 486 + 338",
        "Feedback: Regarde la vidéo Introduction aux Fractions si besoin.",
      ].join("\n"),
      responseLanguage: "fr",
    });

    expect(matches[0]).toMatchObject({
      skillTag: "math:addition",
      studentFriendlyLabel: "Addition",
    });
  });

  it('resolves an explicit arithmetic skill through the active curriculum edition without invoking an AI provider', async () => {
    const matches = await extractLearningContext({
      source: 'homework', subject: 'math', gradeLevel: 'CM1', country: 'France',
      title: 'Multiplication', text: 'Prompt: 23 × 4', responseLanguage: 'fr',
    });

    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      topicId: 'fr-cm1-operations', objectiveId: 'integer-multiplication',
      country: 'fr', gradeLevel: 'CM1', curriculum: 'Cycle 3', curriculumVersion: 'MENE2504620A',
    });
    expect(supabaseMocks.invoke).not.toHaveBeenCalled();
  });

  it('does not assign a curriculum objective when current applicability is absent', async () => {
    supabaseMocks.from.mockImplementation((table: string) => {
      const base = table === 'curriculum_applicability' ? [] : table === 'curriculum_edition' ? [] : [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const query: any = { select: () => query, eq: () => query, lte: () => query, limit: () => query, in: () => query,
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => Promise.resolve({ data: base, error: null }).then(resolve, reject) };
      return query;
    });
    await expect(resolveArithmeticCurriculumMatchForHomework({
      source: 'homework', subject: 'math', gradeLevel: 'CM1', country: 'France', text: 'Prompt: 23 × 4', responseLanguage: 'fr',
    })).resolves.toEqual([]);
    expect(supabaseMocks.invoke).not.toHaveBeenCalled();
  });

  it("does not force fraction prompts into plain addition", () => {
    const matches = __smartLearningResourcesTest.deterministicArithmeticMatch({
      source: "homework",
      subject: "math",
      text: "Prompt: 1/2 + 1/3",
      responseLanguage: "fr",
    });

    expect(matches).toEqual([]);
  });
});
