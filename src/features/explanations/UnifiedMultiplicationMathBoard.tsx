import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { multiplicationPlaceParts } from './multiplicationPedagogy';
import type { MultiplicationAdditionStep, MultiplicationDigitStep, MultiplicationEngineResult } from '@/utils/unifiedMultiplicationEngine';

export type MultiplicationBoardEvent =
  | { kind: 'intro' }
  | {
    kind: 'calculation'; stepIndex: number; revealCheckpointAnswer: boolean; concealIncomingCarry?: boolean; concealActivePlaceValue?: boolean;
    /** The learner has not yet chosen which column or digit comes next: nothing is highlighted. */
    concealActiveColumn?: boolean;
    /** The learner has not yet decided to add the carry: the calculation shows the product only. */
    concealCarryOperation?: boolean;
    /** The product of the two digits was validated and can be displayed. */
    productValidated?: boolean;
    /** The column total was validated, but the learner has not yet decided how to write it. */
    totalValidated?: boolean;
    /** The learner decided where a new line starts: the line opens with its placeholder zeros. */
    rowOpened?: boolean;
  }
  | {
    kind: 'sum'; stepIndex: number; revealCheckpointAnswer?: boolean;
    /** Same meaning as for a calculation, applied to a column of the addition of the lines. */
    concealActiveColumn?: boolean; concealCarryOperation?: boolean; productValidated?: boolean; totalValidated?: boolean;
  }
  | { kind: 'complete' };

/**
 * Direct interaction target: the learner answers a decision by touching a
 * column. The board only reports the chosen option; the column becomes the
 * validated active column once the checkpoint has accepted the answer.
 */
export interface BoardColumnChoice {
  options: Array<{ optionId: string; position: number }>;
  selectedOptionId: string | null;
  triedOptionIds: string[];
  onSelect: (optionId: string) => void;
}

function boardCell(position: number, content: ReactNode, className = '', attributes: Record<string, string | undefined> = {}) {
  return <span key={position} data-position={position} className={cn('flex min-h-9 min-w-0 items-center justify-center rounded-md tabular-nums', className)} {...attributes}>{content}</span>;
}

function multiplicationCarryState(steps: MultiplicationDigitStep[], row: number, multiplicandLength: number, activeStep: MultiplicationDigitStep | null) {
  const carries = new Map<number, number>();
  for (const step of steps) {
    if (step.row !== row) continue;
    // Keep an incoming carry visible while its calculation is the active event.
    // Once playback advances past that event, remove the consumed carry.
    const isActiveIncomingCarry = activeStep?.row === step.row && activeStep.multiplicandColumn === step.multiplicandColumn;
    if (step.consumedCarry && !isActiveIncomingCarry) carries.delete(step.multiplicandColumn);
    if (step.outgoingCarry > 0 && step.carryPosition < multiplicandLength) {
      carries.set(step.carryPosition, step.outgoingCarry);
    }
  }
  return carries;
}

function additionCarryState(steps: MultiplicationAdditionStep[], activeStep: MultiplicationAdditionStep | null) {
  const carries = new Map<number, number>();
  for (const step of steps) {
    const isActiveIncomingCarry = activeStep?.column === step.column;
    if (step.incomingCarry > 0 && !isActiveIncomingCarry) carries.delete(step.column);
    if (step.outgoingCarry > 0) carries.set(step.column + 1, step.outgoingCarry);
  }
  return carries;
}

export function UnifiedMultiplicationMathBoard({
  engine,
  event,
  expression,
  columnChoice,
  method = 'groups',
}: {
  engine: MultiplicationEngineResult;
  event: MultiplicationBoardEvent;
  expression: string;
  columnChoice?: BoardColumnChoice;
  method?: 'tables' | 'groups';
}) {
  const activeStep = event.kind === 'calculation' ? engine.digitSteps[event.stepIndex] ?? null : null;
  const activeSum = event.kind === 'sum' ? engine.additionSteps[event.stepIndex] ?? null : null;
  const currentRow = activeStep?.row ?? 0;
  const isUnansweredCheckpoint = Boolean(event.kind === 'calculation' && !event.revealCheckpointAnswer);
  const concealIncomingCarry = Boolean(event.kind === 'calculation' && event.concealIncomingCarry && isUnansweredCheckpoint);
  const concealActivePlaceValue = Boolean(event.kind === 'calculation' && event.concealActivePlaceValue && isUnansweredCheckpoint);
  const isUnansweredSum = Boolean(event.kind === 'sum' && !event.revealCheckpointAnswer);
  const isUnanswered = isUnansweredCheckpoint || isUnansweredSum;
  const concealActiveColumn = Boolean((event.kind === 'calculation' || event.kind === 'sum') && event.concealActiveColumn && isUnanswered);
  const concealCarryOperation = Boolean((event.kind === 'calculation' || event.kind === 'sum') && event.concealCarryOperation && isUnanswered);
  const productValidated = Boolean((event.kind === 'calculation' || event.kind === 'sum') && event.productValidated);
  const totalValidated = Boolean((event.kind === 'calculation' || event.kind === 'sum') && event.totalValidated);
  const rowOpened = Boolean(event.kind === 'calculation' && event.rowOpened);
  const visibleStepCount = event.kind === 'intro'
    ? 0
    : event.kind === 'calculation'
      ? event.stepIndex + (isUnansweredCheckpoint ? 0 : 1)
      : engine.digitSteps.length;
  const visibleSteps = engine.digitSteps.slice(0, visibleStepCount);
  const visibleAdditionSteps = event.kind === 'intro'
    ? []
    : event.kind === 'sum'
      ? engine.additionSteps.slice(0, event.stepIndex + (isUnansweredSum ? 0 : 1))
      : event.kind === 'complete'
        ? engine.additionSteps
        : [];

  const highestPartialPosition = Math.max(0, ...engine.partialProducts.flatMap(row => Object.keys(row.digitsByResultPosition).map(Number)));
  const highestResultPosition = Math.max(0, ...Object.keys(engine.resultDigitsByPosition).map(Number));
  const columns = Math.max(engine.multiplicandDigits.length, engine.multiplierDigits.length, highestPartialPosition + 1, highestResultPosition + 1, 3);
  // Fixed track widths keep independently sized grid rows on identical place-value centers.
  // 2.75rem keeps every column a 44px touch target for direct selection.
  const gridStyle = { gridTemplateColumns: `1.5rem repeat(${columns}, 2.75rem)` };
  const multiplicationCarries = multiplicationCarryState(visibleSteps, currentRow, engine.multiplicandDigits.length, activeStep);
  const additionCarries = additionCarryState(visibleAdditionSteps, activeSum);
  const partialRows = engine.partialProducts.flatMap(partial => {
    const rowSteps = visibleSteps.filter(step => step.row === partial.row);
    const opening = rowOpened && activeStep?.row === partial.row && activeStep.multiplicandColumn === 0;
    if (rowSteps.length === 0 && !opening) return [];
    const digits: Record<number, number> = {};
    rowSteps.forEach(step => { digits[step.resultPosition] = step.writtenDigit; });
    if (rowSteps.length === engine.multiplicandDigits.length) {
      const finalCarry = rowSteps.at(-1)?.outgoingCarry ?? 0;
      if (finalCarry > 0) digits[engine.multiplicandDigits.length + partial.row] = finalCarry;
    }
    return [{ row: partial.row, digits }];
  });
  const visibleAdditionDigits: Record<number, number> = {};
  visibleAdditionSteps.forEach(step => { visibleAdditionDigits[step.column] = step.writtenDigit; });
  const totalDigits = event.kind === 'complete' ? engine.resultDigitsByPosition : visibleAdditionDigits;
  const activeSumColumn = concealActiveColumn ? undefined : activeSum?.column;
  const sumDigits = activeSum ? activeSum.addends.reduce((total, digit) => total + digit, 0) : 0;
  const choiceByPosition = new Map((columnChoice?.options ?? []).map(option => [option.position, option]));
  const activeColumn = concealActiveColumn ? undefined : activeStep?.multiplicandColumn;
  const activeRow = concealActiveColumn ? undefined : activeStep?.row;
  const activeResultPosition = concealActiveColumn ? undefined : activeStep?.resultPosition;
  const placeName = (position: number) => position === 0 ? 'unités' : position === 1 ? 'dizaines' : position === 2 ? 'centaines' : `position ${position + 1}`;

  return <div
    className="w-full min-w-0 rounded-2xl border border-sky-200 bg-sky-50 p-3 shadow-inner dark:border-sky-900 dark:bg-sky-950/30 sm:p-4"
    data-testid="unified-math-board"
    data-operation="multiplication"
    data-phase={event.kind}
    data-active-row={activeRow}
    data-decision-pending={concealActiveColumn || concealCarryOperation ? 'true' : undefined}
    data-column-choice={columnChoice ? 'true' : undefined}
    data-active-sum-column={activeSumColumn}
    data-active-column={activeColumn}
    data-incoming-carry={concealIncomingCarry || concealActiveColumn || concealCarryOperation ? undefined : activeStep?.incomingCarry}
    data-event-step-index={event.kind === 'calculation' ? event.stepIndex : undefined}
  >
    <div className="mb-3 flex min-w-0 items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200">
      <span>{columnChoice ? 'Touche une colonne' : concealActiveColumn ? 'À toi de décider' : event.kind === 'sum' ? 'Addition des produits' : activeStep ? 'Calcul de la colonne active' : event.kind === 'complete' ? 'Calcul terminé' : 'Préparation'}</span>
      <span className="shrink-0">{expression}</span>
    </div>
    <div className="mx-auto w-full max-w-sm overflow-x-auto rounded-xl bg-white px-2 py-4 shadow-sm dark:bg-slate-950 sm:px-4" data-testid="multiplication-board-scroll-region">
      <div className="mx-auto grid w-fit gap-0.5 text-center font-mono text-xs font-semibold text-slate-500 sm:gap-1 sm:text-sm" style={gridStyle} data-testid="multiplication-carry-row">
        <span aria-hidden="true" />
        {Array.from({ length: columns }, (_, index) => {
          const position = columns - index - 1;
          const value = multiplicationCarries.get(position);
          const hideThisCarry = concealIncomingCarry && activeStep?.multiplicandColumn === position;
          const isIncoming = value !== undefined && activeColumn === position && !concealCarryOperation;
          const visibleValue = hideThisCarry ? undefined : value;
          return boardCell(position, visibleValue ?? '', visibleValue ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100' : '', {
            'data-carry-value': visibleValue === undefined ? undefined : String(visibleValue),
            'data-carry-kind': visibleValue === undefined ? undefined : isIncoming ? 'incoming' : 'pending',
            'data-place-value': placeName(position),
          });
        })}
      </div>
      <div className="mx-auto grid w-fit gap-0.5 text-center font-mono text-xl font-bold text-slate-900 dark:text-slate-100 sm:gap-1 sm:text-2xl" style={gridStyle} data-testid="multiplicand-row">
        <span aria-hidden="true" />
        {Array.from({ length: columns }, (_, index) => {
          const position = columns - index - 1;
          const digit = engine.multiplicandDigits[position];
          const isActive = activeColumn === position;
          const choice = choiceByPosition.get(position);
          const chosen = choice !== undefined && columnChoice?.selectedOptionId === choice.optionId;
          const tried = choice !== undefined && Boolean(columnChoice?.triedOptionIds.includes(choice.optionId));
          // A chosen column is only a proposal: it gets its own outline, never the validated highlight.
          const content = choice && columnChoice ? <>
            {digit ?? ''}
            <button
              type="button"
              className={cn(
                'absolute inset-x-0 top-0 z-10 h-[200%] rounded-md border-2 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12C6A0] focus-visible:ring-offset-1',
                chosen ? 'border-solid border-[#12C6A0] bg-[#12C6A0]/15' : 'border-dashed border-[#9FE1CB] bg-transparent',
                tried && 'cursor-not-allowed border-slate-300 opacity-60 dark:border-slate-600',
              )}
              aria-label={`Choisir la colonne des ${placeName(position)}${tried ? ' (déjà essayé)' : ''}`}
              aria-pressed={chosen}
              disabled={tried}
              data-testid="board-column-target"
              data-option-id={choice.optionId}
              data-selected={chosen ? 'true' : 'false'}
              data-tried={tried ? 'true' : 'false'}
              onClick={() => columnChoice.onSelect(choice.optionId)}
            />
          </> : digit ?? '';
          return boardCell(position, content, cn(choice && 'relative', isActive ? 'bg-amber-100 text-amber-950 dark:bg-amber-900/60 dark:text-amber-50' : ''), {
            'data-active-digit': isActive ? 'true' : undefined,
            'data-digit-value': digit === undefined ? undefined : String(digit),
            'data-place-value': placeName(position),
            'data-column-proposed': chosen ? 'true' : undefined,
            'aria-label': isActive ? concealActivePlaceValue ? `Chiffre actif : ${digit}` : `Chiffre actif des ${placeName(position)} : ${digit}` : undefined,
          });
        })}
      </div>
      <div className="mx-auto grid w-fit gap-0.5 text-center font-mono text-xl font-bold text-slate-900 dark:text-slate-100 sm:gap-1 sm:text-2xl" style={gridStyle} data-testid="multiplier-row">
        <span className="text-lg font-sans font-normal text-slate-500" aria-hidden="true">×</span>
        {Array.from({ length: columns }, (_, index) => {
          const position = columns - index - 1;
          const digit = engine.multiplierDigits[position];
          const isActive = activeRow === position;
          return boardCell(position, digit ?? '', isActive ? 'bg-amber-100 text-amber-950 dark:bg-amber-900/60 dark:text-amber-50' : '', {
            'data-active-digit': isActive ? 'true' : undefined,
            'data-digit-value': digit === undefined ? undefined : String(digit),
            'data-place-value': placeName(position),
            'aria-label': isActive ? `Chiffre multiplicateur actif des ${placeName(position)} : ${digit}` : undefined,
          });
        })}
      </div>
      <div className="my-2 border-t-2 border-slate-400 dark:border-slate-600" data-testid="operand-separator" />
      <div className="space-y-1" data-testid="partial-products">
        {partialRows.map(row => <div className="mx-auto grid w-fit gap-0.5 text-center font-mono text-lg font-bold text-slate-900 dark:text-slate-100 sm:gap-1 sm:text-xl" style={gridStyle} key={row.row} data-testid={`partial-product-${row.row}`} data-partial-row={row.row}>
          <span className="text-xs font-sans text-slate-400" aria-hidden="true">{row.row > 0 ? '+' : ''}</span>
          {Array.from({ length: columns }, (_, index) => {
            const position = columns - index - 1;
            const isCurrent = activeRow === row.row && activeResultPosition === position;
            const isSumAddend = activeSumColumn === position;
            // A line that counts tens (or more) has nothing in the columns to its right: the zero keeps the place.
            const isShiftZero = row.digits[position] === undefined && position < row.row;
            return boardCell(position, row.digits[position] ?? (isShiftZero ? 0 : ''), isCurrent ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100' : isSumAddend ? 'bg-amber-100 text-amber-950 dark:bg-amber-900/60 dark:text-amber-50' : isShiftZero ? 'text-slate-400 dark:text-slate-500' : '', {
              'data-shift-zero': isShiftZero ? 'true' : undefined,
              'data-sum-addend': isSumAddend ? 'true' : undefined,
              'data-result-position': String(position),
              'data-current-result-digit': isCurrent ? 'true' : undefined,
              'data-place-value': placeName(position),
            });
          })}
        </div>)}
      </div>
      {activeStep && !concealActiveColumn && <div
        className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-center font-mono text-sm font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-100"
        data-testid="active-multiplication-calculation"
        data-intermediate={isUnansweredCheckpoint && !totalValidated ? undefined : activeStep.intermediate}
        data-product={concealCarryOperation && productValidated ? activeStep.multiplicandDigit * activeStep.multiplierDigit : undefined}
        data-written-digit={isUnansweredCheckpoint ? undefined : activeStep.writtenDigit}
        data-outgoing-carry={isUnansweredCheckpoint ? undefined : activeStep.outgoingCarry}
      >
        {concealCarryOperation
          ? <span>{activeStep.multiplicandDigit} × {activeStep.multiplierDigit} = {productValidated ? activeStep.multiplicandDigit * activeStep.multiplierDigit : '?'}</span>
          : <span>{activeStep.multiplicandDigit} × {activeStep.multiplierDigit}{activeStep.incomingCarry > 0 ? ` + ${concealIncomingCarry ? '?' : activeStep.incomingCarry}` : ''} = {isUnansweredCheckpoint && !totalValidated ? '?' : activeStep.intermediate}</span>}
        {!isUnansweredCheckpoint && <span className="ml-2 text-emerald-700 dark:text-emerald-300">Écris {activeStep.writtenDigit}{activeStep.outgoingCarry > 0 ? ` · retiens ${activeStep.outgoingCarry}` : ''}</span>}
      </div>}
      {activeSum && !concealActiveColumn && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-center font-mono text-sm font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-100" data-testid="active-multiplication-sum" data-column={activeSum.column} data-total={isUnansweredSum && !totalValidated ? undefined : activeSum.total} data-digits-sum={concealCarryOperation && productValidated ? sumDigits : undefined} data-written-digit={isUnansweredSum ? undefined : activeSum.writtenDigit} data-incoming-carry={concealCarryOperation ? undefined : activeSum.incomingCarry} data-outgoing-carry={isUnansweredSum ? undefined : activeSum.outgoingCarry}>
        {concealCarryOperation
          ? <>{activeSum.addends.join(' + ')} = {productValidated ? sumDigits : '?'}</>
          : <>{activeSum.addends.join(' + ')}{activeSum.incomingCarry > 0 ? ` + ${activeSum.incomingCarry}` : ''} = {isUnansweredSum ? (totalValidated ? activeSum.total : '?') : `${activeSum.total} · écris ${activeSum.writtenDigit}${activeSum.outgoingCarry > 0 ? ` · retiens ${activeSum.outgoingCarry}` : ''}`}</>}
      </p>}
      {engine.partialProducts.length > 1 && (event.kind === 'sum' || visibleAdditionSteps.length > 0) && <>
        <div className="my-2 border-t-2 border-slate-400 dark:border-slate-600" data-testid="final-addition-separator" />
        <div className="mx-auto grid w-fit gap-0.5 text-center font-mono text-xs font-semibold text-violet-700 dark:text-violet-200 sm:gap-1" style={gridStyle} data-testid="addition-carry-row">
          <span aria-hidden="true">+</span>
          {Array.from({ length: columns }, (_, index) => {
            const position = columns - index - 1;
            const value = additionCarries.get(position);
            return boardCell(position, value ?? '', value ? 'bg-violet-100 dark:bg-violet-900/50' : '', {
              'data-carry-value': value === undefined ? undefined : String(value),
              'data-carry-kind': value === undefined ? undefined : activeSumColumn === position && !concealCarryOperation ? 'incoming-addition' : 'addition',
              'data-place-value': placeName(position),
            });
          })}
        </div>
        <div className="mx-auto grid w-fit gap-0.5 text-center font-mono text-xl font-bold text-emerald-700 dark:text-emerald-300 sm:gap-1 sm:text-2xl" style={gridStyle} data-testid="final-total">
          <span aria-hidden="true" />
          {Array.from({ length: columns }, (_, index) => {
            const position = columns - index - 1;
            return boardCell(position, totalDigits[position] ?? '', activeSumColumn === position ? 'bg-emerald-100 dark:bg-emerald-900/50' : '', {
              'data-total-digit': totalDigits[position] === undefined ? undefined : String(totalDigits[position]),
              'data-place-value': placeName(position),
            });
          })}
        </div>
      </>}
      {event.kind === 'complete' && <p className="mt-3 text-center text-sm font-medium text-emerald-800 dark:text-emerald-200" data-testid="multiplication-final-result">{expression} = {engine.product}</p>}
    </div>
    {event.kind === 'intro' && method === 'tables' && <div className="mt-2 space-y-2 rounded-xl bg-white p-3 text-sm text-slate-800 dark:bg-slate-950 dark:text-slate-100" data-testid="multiplication-table-intro">
      <p className="font-semibold">Multiplication posée</p>
      <p>Utilise les tables pour multiplier les chiffres de chaque colonne. Aligne les rangs et reporte les retenues si nécessaire.</p>
      {multiplicationPlaceParts(engine.multiplicand).length > 1 && <p className="font-mono" data-testid="multiplication-place-parts">{engine.multiplicand} = {multiplicationPlaceParts(engine.multiplicand).join(' + ')}</p>}
    </div>}
    {event.kind === 'intro' && method === 'groups' && engine.multiplier >= 2 && engine.multiplier <= 9 && <div className="mt-2 space-y-2 rounded-xl bg-white p-2 text-sm text-slate-800 dark:bg-slate-950 dark:text-slate-100" data-testid="multiplication-concept-visual">
      <p className="font-semibold">{engine.multiplier} boîtes de {engine.multiplicand} billes</p>
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-5" aria-label={`${engine.multiplier} groupes de ${engine.multiplicand}`}>
        {Array.from({ length: engine.multiplier }, (_, group) => <div key={group} className="rounded border border-teal-300 bg-teal-50 p-1 text-center font-semibold text-teal-900 dark:bg-teal-950 dark:text-teal-100" data-testid="multiplication-concept-group">{engine.multiplicand}</div>)}
      </div>
      {multiplicationPlaceParts(engine.multiplicand).length > 1 && <p className="text-center font-semibold" data-testid="multiplication-place-parts">{engine.multiplicand} = {multiplicationPlaceParts(engine.multiplicand).join(' + ')}</p>}
      <p className="text-xs">On multiplie chaque partie par {engine.multiplier}, puis on réunit les quantités.</p>
    </div>}
  </div>;
}
