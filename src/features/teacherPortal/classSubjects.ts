import { familyRpc } from '@/features/family/familyApi';

export type ClassSubject = {
  id: string;
  subject_id: string | null;
  name: string;
  archived: boolean;
};
export type ClassSubjectCatalog = {
  subjects: ClassSubject[];
  available: { id: string; name: string }[];
};

export type SubjectAction =
  | { action: 'add_curriculum'; subject_id: string }
  | { action: 'add_all' }
  | { action: 'add_custom'; name: string }
  | { action: 'archive' | 'restore'; workspace_id: string };

export const classSubjectsKey = (classId: string, userId?: string) =>
  ['teacher-class-subjects-workspaces', userId, classId] as const;

export function classSubjectsRpc<T>(classId: string, action: string, input: object = {}) {
  return familyRpc<T>('teacher_class_subjects', { class_key: classId, action, input });
}
