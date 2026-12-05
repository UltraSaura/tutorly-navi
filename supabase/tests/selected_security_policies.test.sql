-- Read-only regression checks for the four approved, non-contextual fixes.
-- Run against the connected database. A reverted rule raises division by zero.
SELECT 'hidden_navigation_is_not_visible_to_ordinary_users' AS test,
  1 / CASE WHEN EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sidebar_tabs'
      AND policyname = 'Allow users to view sidebar tabs'
      AND roles = ARRAY['authenticated']::name[]
      AND qual = '(is_visible IS TRUE)'
  ) THEN 1 ELSE 0 END AS passed;

SELECT 'prompt_assignments_require_system_permission_even_with_legacy_rules' AS test,
  1 / CASE WHEN EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'subject_prompt_assignments'
      AND policyname = 'selected_prompt_assignment_read_guard'
      AND permissive = 'RESTRICTIVE' AND cmd = 'SELECT'
      AND roles = ARRAY['authenticated']::name[]
      AND qual = 'has_admin_permission(auth.uid(), ''system.manage''::text)'
  ) AND EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'subject_prompt_assignments'
      AND policyname = 'Allow users to view subject assignments'
      AND qual = 'has_admin_permission(auth.uid(), ''system.manage''::text)'
  ) THEN 1 ELSE 0 END AS passed;

SELECT 'public_cannot_create_arbitrary_explanations' AS test,
  1 / CASE WHEN NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'explanations_cache'
      AND cmd IN ('INSERT', 'ALL')
      AND (roles && ARRAY['public', 'anon']::name[] OR with_check = 'true')
  ) AND EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'explanations_cache'
      AND policyname = 'family_explanation_scope'
      AND with_check LIKE '%can_write_learner%'
  ) THEN 1 ELSE 0 END AS passed;

SELECT 'legacy_explanations_require_an_authorized_attempt_or_admin_permission' AS test,
  1 / CASE WHEN EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'exercise_explanations_cache'
      AND policyname = 'selected_legacy_explanation_read_guard'
      AND permissive = 'RESTRICTIVE' AND cmd = 'SELECT'
      AND roles = ARRAY['authenticated']::name[]
      AND qual LIKE '%has_admin_permission(auth.uid(), ''system.manage''::text)%'
      AND qual LIKE '%FROM exercise_attempts a%'
      AND qual LIKE '%a.explanation_id = exercise_explanations_cache.id%'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'exercise_explanations_cache'
      AND cmd = 'SELECT' AND qual = 'true'
  ) AND EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'exercise_explanations_cache'
      AND policyname = 'family_legacy_cache_lock' AND permissive = 'RESTRICTIVE'
  ) THEN 1 ELSE 0 END AS passed;