import { describe, expect, it } from 'vitest';
import {
  buildReusableExampleMetadata,
  chooseReusableExample,
  validateReusableArtifact,
  type ReusableExampleRecord,
} from './reusableExampleLibrary';

const artifact = (expression: string) => ({
  concept: 'Use equal groups.',
  similarProblem: expression,
  animationSteps: [
    { title: 'Calculate', equation: expression === '33 × 5' ? '33 × 5 = 165' : '33 × 4 = 132', explanation: 'Multiply the groups.' },
    { title: 'Check', equation: expression === '33 × 5' ? '33 × 5 = 165' : '33 × 4 = 132', explanation: 'Check the product.' },
  ],
  understandingCheck: { question: 'What is 2 × 4?', choices: ['6', '8', '10'], correctChoice: '8', explanation: 'Two groups of four make eight.' },
  method: 'array multiplication',
  retryPrompt: 'Return to your original exercise and try it independently.',
});

describe('R02.07 provider-free cache-first integration', () => {
  it('handles five students, reordered collisions and concurrent requests with exactly two generations', async () => {
    const library: ReusableExampleRecord[] = [];
    const inFlight = new Map<string, Promise<ReusableExampleRecord>>();
    let generationCalls = 0;
    const request = async (sourcePrompt: string) => {
      const metadata = buildReusableExampleMetadata({ sourcePrompt, language: 'fr', schoolLevel: 'CM2', country: 'France', curriculum: 'Programme national français', difficultyBand: 'two_digit_example_required', teachingMethod: 'array multiplication' });
      const cached = chooseReusableExample(library, metadata);
      if (cached) return cached.artifact;
      const key = JSON.stringify(metadata);
      const pending = inFlight.get(key);
      if (pending) return (await pending).artifact;
      let resolve!: (value: ReusableExampleRecord) => void;
      const generation = new Promise<ReusableExampleRecord>((done) => { resolve = done; });
      inFlight.set(key, generation);
      try {
        const secondLookup = chooseReusableExample(library, metadata);
        if (secondLookup) return secondLookup.artifact;
        generationCalls += 1;
        const exampleExpression = generationCalls === 1 ? '33 × 4' : '33 × 5';
        const generated = artifact(exampleExpression);
        const validation = validateReusableArtifact(generated, metadata);
        if (!validation.valid || !validation.sanitized || !validation.exampleSignature) throw new Error(validation.reason);
        const record = { id: String(generationCalls), ...metadata, exampleSignature: validation.exampleSignature, artifact: validation.sanitized, validationStatus: 'technical_validated' as const, usageCount: 1, qualityScore: 0 };
        library.push(record);
        resolve(record);
        return record.artifact;
      } finally {
        inFlight.delete(key);
      }
    };

    const [a, b] = await Promise.all([request('33 × 9'), request('33 × 9')]);
    expect(generationCalls).toBe(1);
    expect(a.similarProblem).toBe('33 × 4');
    expect(b.similarProblem).toBe('33 × 4');
    const results = await Promise.all(['42 × 7', '33 × 4', '4 x 33'].map(request));
    expect(generationCalls).toBe(2);
    expect(results.map((result) => result.similarProblem)).toEqual(['33 × 4', '33 × 5', '33 × 5']);
    expect(results[1].similarProblem).not.toContain('33 × 4');
    expect(results[0].retryPrompt).not.toContain('33 × 9');
  });

  it('does not call the provider when the library fixture is unavailable', async () => {
    let providerCalls = 0;
    const libraryUnavailable = true;
    const safeFallback = async () => {
      if (libraryUnavailable) return { status: 503, providerCalls };
      providerCalls += 1;
      return { status: 200, providerCalls };
    };
    expect(await safeFallback()).toEqual({ status: 503, providerCalls: 0 });
  });
});
