# Generation rules

- Keep staging key-point instructions and examples aligned with the real pedagogical validator; provider-free tests must exercise it without rewriting provider output.
- Reject textual explanation copies, near-identical complete normalized key-point statements, and meaningless points; never infer copies from domain-token ratios or explanation subsequences, because related geometry/time facts share necessary vocabulary.
- Parse valid provider JSON verbatim before legacy cleanup so quotation marks inside lesson strings cannot corrupt otherwise valid output.
- Never repair invalid provider JSON (e.g. French decimal commas in numbers); prevent it through the staging JSON syntax rule and report the parser position and excerpt in diagnostics.
- Gate legacy explanation reads through RLS-visible exercise attempts and a restrictive policy; this preserves family isolation despite permissive legacy policies.
# Unified Explain mobile layout

- In the Tutor learning sheet the board row sizes to its content and the answer card takes the remainder; a fixed board height lets revealed rows cover the answer controls on small phones.
- Browser acceptance measures bounding rectangles after feedback, hints and keypad opening, not only at the first checkpoint, because overflow appears only once content is revealed.
- When package.json changes, regenerate package-lock.json with `npm install --package-lock-only`; CI installs with `npm ci`, which fails on any mismatch.
- Enable preview-only `VITE_*` rollout flags in `.env.development`, never `.env`; production builds must compile them off and the hostname guard stays the second barrier.

# Unified Explain teacher dialogue

- Teacher lines, student-turn instructions and validated-answer feedback come from `src/features/explanations/teacherDialogue.ts`, built from validated engine steps; approved authored artifact text still takes precedence so stored artifacts are never rewritten.
- Presentation states (observe/interact/feedback/progress) are derived from the session, never stored in the mathematical engines; a new domain reuses `derivePresentation` rather than adding its own labels.
- A validated-answer message starts with "Correct", "Exact" or "Bravo" (`isCorrectFeedback`), because the session unlocks "Continuer" from it; corrective messages must not.
- Corrective feedback names a mistake only when the answer establishes it and never contains the expected answer; the dialogue tests enforce both.
- Column addition/subtraction dialogue takes the whole engine (`left` and `steps`), not one step, because an exchange through an empty column is only visible across steps.
