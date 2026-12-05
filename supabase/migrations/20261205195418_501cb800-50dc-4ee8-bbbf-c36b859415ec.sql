-- Selected findings only: navigation, prompt assignments, explanation creation, legacy explanation reads.
ALTER POLICY "Allow users to view sidebar tabs" ON public.sidebar_tabs
  TO authenticated USING (is_visible IS TRUE);

ALTER POLICY "Allow users to view subject assignments" ON public.subject_prompt_assignments
  TO authenticated USING (public.has_admin_permission(auth.uid(), 'system.manage'));
CREATE POLICY selected_prompt_assignment_read_guard ON public.subject_prompt_assignments
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.has_admin_permission(auth.uid(), 'system.manage'));

-- Server clients bypass RLS; existing family_explanation_scope continues to
-- authorize legitimate learner-linked writes without a public insertion rule.
DROP POLICY "System can create explanations" ON public.explanations_cache;

ALTER POLICY "Authenticated users can view exercise explanations cache" ON public.exercise_explanations_cache
  TO authenticated USING (
    public.has_admin_permission(auth.uid(), 'system.manage')
    OR EXISTS (
      SELECT 1 FROM public.exercise_attempts a
      WHERE a.explanation_id = exercise_explanations_cache.id
    )
  );
ALTER POLICY "Users can view exercise explanations cache" ON public.exercise_explanations_cache
  TO authenticated USING (
    public.has_admin_permission(auth.uid(), 'system.manage')
    OR EXISTS (
      SELECT 1 FROM public.exercise_attempts a
      WHERE a.explanation_id = exercise_explanations_cache.id
    )
  );
-- Guard against the legacy permissive ALL policy. The attempt subquery is
-- SECURITY INVOKER and therefore honors the existing learner/guardian RLS.
CREATE POLICY selected_legacy_explanation_read_guard ON public.exercise_explanations_cache
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    public.has_admin_permission(auth.uid(), 'system.manage')
    OR EXISTS (
      SELECT 1 FROM public.exercise_attempts a
      WHERE a.explanation_id = exercise_explanations_cache.id
    )
  );