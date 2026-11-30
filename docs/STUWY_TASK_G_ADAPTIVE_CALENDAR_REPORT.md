# STUWY Task G — Adaptive learning calendar and exam preparation

Status: PARTIAL — functional provider-free calendar slice delivered; hosted persistence remains pending a separately authorized migration.

## Delivered

- Added `/calendar` to the existing application route and desktop navigation; the Learn page links into it without creating a competing student navigation system.
- Added French and English assessment registration with subject, title, date and daily availability.
- Added deterministic preparation plans based on existing published recommendation resources, with prerequisite review, lesson/guided practice, independent practice, retrieval and transfer steps.
- Enforced a 15–60 minute daily workload cap. Unavailable/unpublished resources are excluded; when no recommendation is available, the plan uses an honest generic curriculum fallback without inventing a lesson link.
- Date changes regenerate future tasks while preserving completed/missed task status. Overdue planned tasks are marked missed.
- Task rows support opening existing lesson routes and marking work completed. Account state is keyed by authenticated learner ID in local storage, so Student A/B state cannot overlap.

## Verification

- Focused calendar tests: 3/3 pass.
- Full Vitest: 126 files, 1,199 tests pass.
- TypeScript: pass.
- Production build: pass.
- Focused ESLint for changed files: pass.
- Browser smoke with isolated Student A: assessment creation and reload persistence pass at 390px and 1280px.
- English browser smoke pass at 375px.
- Existing F.08 signed-in accounts and staging infrastructure were reused; no database activation, account creation, or hosted migration was repeated.
- Screenshots: `/private/tmp/g-calendar-fr-390.png`, `/private/tmp/g-calendar-fr-1280.png`, `/private/tmp/g-calendar-en-375.png`.

## Limitations

This first Task G slice stores calendar assessments/tasks in account-scoped browser local storage. It does not yet synchronize plans across devices or persist calendar history in Supabase. A future minimal `student_assessments` / `student_calendar_tasks` migration should be prepared and locally replayed before any hosted authorization. No hosted migration was applied during Task G.

Preview is READY for the Task G implementation at https://stuwy-7wwg7w7kz-stuwy.vercel.app and both Vercel checks are successful for commit `2a7cb4b7b4b97dd95790954850d997feb6eb5028`. The supplied hosted Actions run `46444596840` validates the prior verified F.08 head; the GitHub connector exposes no new Actions run for this push SHA, so exact-head hosted CI is not claimed.
