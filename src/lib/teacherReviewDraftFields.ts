import type { LessonV2 } from '@/types/lesson-generator';

export type ReviewDraftContent = { levels?: Array<{ id?: string; level_number?: number; title?: string; lesson: LessonV2 }> };

export type DraftChange = { path: string[]; value: string };
const editable = new Set([
  'title','purpose','difficulty','lesson_goal','description','check_question',
  'remediation_hint','label','text','takeaway','content','question','hint',
  'success_feedback','error_feedback','explanation','context','instruction',
  'representation','reason','left','right','conclusion','expected_idea',
  'feedback','detect_if','remediation_strategy','correct_answer',
]);
const textArrays = new Set(['success_criteria','hints','choices','steps']);
const excluded = new Set(['activity','visual','data','objective_ids','mastery','skills','id','type']);

export function editableDraftFields(level: unknown, index: number): DraftChange[] {
  const fields: DraftChange[] = [];
  function visit(value: unknown, path: string[]) {
    const key = path[path.length - 1];
    if (excluded.has(key)) return;
    if (typeof value === 'string') {
      const parent = path[path.length - 2];
      if (editable.has(key) || (/^\d+$/.test(key) && textArrays.has(parent))) {
        fields.push({ path, value });
      }
    } else if (Array.isArray(value)) {
      value.forEach((item, i) => visit(item, [...path, String(i)]));
    } else if (value && typeof value === 'object') {
      Object.entries(value).forEach(([name, item]) => visit(item, [...path, name]));
    }
  }
  visit(level, ['levels', String(index)]);
  return fields;
}

