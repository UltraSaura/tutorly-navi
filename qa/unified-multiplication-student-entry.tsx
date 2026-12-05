import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { BrowserRouter } from 'react-router-dom';
import { UnifiedExplainSessionCore } from '@/pages/dev/UnifiedExplainPrototypePage';
import ownerBatchJson from './fixtures/stuwy_cm1_multiplications_batch_001.json';
import type { UnifiedArtifactLibraryMetadata } from '@/features/explanations/unifiedTeachingArtifactLibrary';
import type { UnifiedTeachingArtifact } from '@/features/explanations/unifiedTeachingArtifact';
import '@/index.css';

function UnifiedStudentLayoutQa() {
  const [returned, setReturned] = useState(false);
  const expression = new URLSearchParams(window.location.search).get('expression') ?? '23 × 4';
  const requestedMode = new URLSearchParams(window.location.search).get('assistance') ?? 'guided';
  const initialAssistanceMode = requestedMode === 'independent' || requestedMode === 'intensive' ? requestedMode : 'guided';
  const artifact = (ownerBatchJson as UnifiedTeachingArtifact[]).find(item => item.canonicalExample.expression === expression);
  const metadata = artifact?.metadata as UnifiedArtifactLibraryMetadata | undefined;
  const context = {
    learnerId: 'provider-free-layout-fixture',
    countryCode: metadata?.countryCode ?? 'FR',
    curriculum: metadata?.curriculum ?? 'Cycle 3',
    curriculumVersion: metadata?.curriculumVersion ?? 'MENE2504620A',
    grade: metadata?.schoolLevel ?? 'CM1',
    language: (metadata?.language ?? 'fr') as 'fr' | 'en',
    objectiveId: metadata?.objectiveId,
    learningObjective: metadata?.learningObjective,
    teachingMethod: metadata?.teachingMethod,
    mathematicalConvention: metadata?.mathematicalConvention,
    difficultyBand: metadata?.difficultyBand,
  };
  return <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/40 p-0 text-foreground md:items-center md:p-4" data-testid="embedded-student-layout-qa">
    <div className="flex h-[100dvh] w-full max-w-none flex-col overflow-hidden rounded-none border-0 bg-card shadow-lg md:h-[min(90dvh,820px)] md:max-w-5xl md:rounded-2xl md:border" data-testid="explanation-modal-shell">
      <div className="min-h-0 flex-1 overflow-hidden" data-testid="explanation-modal-scroll">
        <div className="flex h-full min-h-0 flex-col">
          {returned
            ? <p role="status" data-testid="original-homework-returned">Retour à l’exercice original prêt</p>
            : <UnifiedExplainSessionCore
                initialExpression={expression}
                studentContext={context}
                originalHomeworkText="Exercice original : 44 × 9"
                onRetryOriginal={() => setReturned(true)}
                preloadedArtifact={artifact}
                resolvedArtifactMetadata={metadata}
                evidenceMode="synthetic"
                initialAssistanceMode={initialAssistanceMode}
              />}
        </div>
      </div>
    </div>
  </div>;
}

export { UnifiedStudentLayoutQa };
createRoot(document.getElementById('root')!).render(<HelmetProvider><BrowserRouter><UnifiedStudentLayoutQa /></BrowserRouter></HelmetProvider>);
