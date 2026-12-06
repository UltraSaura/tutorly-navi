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

# Decision-based guided learning

- A decision checkpoint is an ordinary adaptive checkpoint with `kind: 'decision'` whose `expectedAnswer` is the correct option id; a new family builds its choices with `buildDecisionChoices` (`decisionCheckpoint.ts`) instead of adding a second teaching engine.
- Nothing shown before a decision (teacher line, title, board highlight, calculation line, earlier feedback on the same column) may point at its correct option; the journey tests enforce it, because a hint given in advance turns the decision into an instruction.
- The board writes or highlights only what a validated checkpoint has earned (`revealStage`, `decisionState`); the session derives this from completed checkpoints, never from the mathematical engine.
- An unassisted decision is recorded as `correct_attempt`/`correct` with `evidenceFacet: 'procedural_decision'`, never as `independent`, and does not count towards reducing support; choosing among options is not mastery of the procedure.
- A column keeps the support level it started with; a change of support applies from the next column so a validated step is never asked again.
- Authored artifact text is not used on a column while that column still has a pending decision, since it was written for one calculation per column; it applies again once the board has reacted.

# Natural teaching and remediation

- Student multiplication introductions are self-paced; explain meaning and place value before procedure, with vocabulary adapted to grade and assistance. Preserve approved artifact provenance.
- Every wrong multiplication response offers conceptual remediation on the existing teacher surface, with no premature answer and no unsupported diagnosis of a lasting learning gap. Retain the existing immediate corrective feedback and assisted evidence policy. Expanded explanation is optional and must be checked for mobile accessibility.
