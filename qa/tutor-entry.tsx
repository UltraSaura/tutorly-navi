import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import AIResponse from '@/components/user/chat/AIResponse';
import type { Message, ProblemSubmission } from '@/types/chat';
import '@/index.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const params = new URLSearchParams(window.location.search);
const flow = params.get('flow') || 'simple';
const answer = params.get('answer') || '4';
const now = new Date();
const groupedProblem: ProblemSubmission = {
  id: 'qa-grouped-problem', submissionId: 'qa-grouped-submission', type: 'grouped_problem',
  rawText: '23 × 4', statement: '23 × 4', title: 'Calcul', attachments: [],
  sections: [{ id: 'qa-section', title: 'Calcul', rows: [{
    id: 'qa-row', label: 'a', prompt: '23 × 4', answerType: 'text', rowKind: 'calculation', options: [],
    studentAnswer: answer,
    evaluation: { status: 'incorrect', isCorrect: false, justificationProvided: false, feedback: 'Réessaie.' },
  }] }],
  status: 'evaluated',
};
const groupedMessages: Message[] = [
  { id: 'qa-grouped-message', role: 'assistant', content: '', timestamp: now, problemSubmission: groupedProblem },
];

function TutorEntryQa() {
  const messages: Message[] = flow === 'grouped' ? groupedMessages : [
    { id: 'qa-homework', role: 'user', content: `23 × 4 ma réponse ${params.get('answer') || '4'}`, timestamp: now },
    { id: 'qa-evaluation', role: 'assistant', content: 'INCORRECT', timestamp: now },
  ];
  return (
    <AIResponse
      messages={messages}
      isLoading={false}
      onSubmitAnswer={() => undefined}
      onSubmitGroupedAnswers={async () => undefined}
    />
  );
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <HelmetProvider>
      <BrowserRouter><TutorEntryQa /></BrowserRouter>
    </HelmetProvider>
  </QueryClientProvider>,
);
