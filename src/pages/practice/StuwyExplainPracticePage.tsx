import { PageMeta } from '@/components/seo/PageMeta';
import { InteractiveStudentSession } from '@/features/explanations/InteractiveStudentSession';

export default function StuwyExplainPracticePage() {
  return (
    <main className="min-h-screen bg-[#F7F8FC] px-4 pb-28 pt-5 text-[#17213C]">
      <PageMeta title="Stuwy Explain | Practice" description="Work through a guided written-subtraction explanation with feedback and animation." />
      <div className="mx-auto max-w-3xl">
        <header className="mb-5">
          <p className="text-sm font-bold text-[#087F68]">Maths · Stuwy Explain</p>
          <h1 className="mt-1 text-2xl font-extrabold">Understand written subtraction</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#667085]">A guided, deterministic tutor session with visual compensation, hints, correction checks and a separate animation tab.</p>
        </header>
        <InteractiveStudentSession
          grade="CM1"
          storageKey="tutorly:stuwy-explain:subtraction"
          practiceHref="/practice"
        />
      </div>
    </main>
  );
}
