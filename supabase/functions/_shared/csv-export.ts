export function csvCell(value: unknown, untrustedText = false): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (untrustedText && /^[\s]*[=+@-]/u.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildGuardianProgressCsv(child: {
  firstName?: string | null;
  lastName?: string | null;
  grade?: string | null;
}, exercises: Array<{
  createdAt: string;
  subject: string | null;
  content: string | null;
  isCorrect: boolean | null;
  attempts: number | null;
  seconds: number | null;
}>): string {
  const rows: Array<Array<{ value: unknown; untrusted?: boolean }>> = [
    [{ value: 'Child Progress Report' }],
    [{ value: '' }],
    [{ value: 'Child Name' }, { value: `${child.firstName ?? ''} ${child.lastName ?? ''}`.trim(), untrusted: true }],
    [{ value: 'Grade Level' }, { value: child.grade || 'N/A', untrusted: true }],
    [{ value: 'Report Generated' }, { value: new Date().toISOString() }],
    [{ value: '' }],
    ['Date', 'Subject', 'Exercise', 'Result', 'Attempts', 'Time Spent (seconds)'].map(value => ({ value })),
    ...exercises.map(exercise => [
      { value: exercise.createdAt },
      { value: exercise.subject || 'General', untrusted: true },
      { value: (exercise.content ?? '').slice(0, 100), untrusted: true },
      { value: exercise.isCorrect ? 'Correct' : 'Incorrect' },
      { value: exercise.attempts ?? 0 },
      { value: exercise.seconds ?? 0 },
    ]),
  ];
  return rows.map(row => row.map(cell => csvCell(cell.value, cell.untrusted)).join(',')).join('\r\n');
}
