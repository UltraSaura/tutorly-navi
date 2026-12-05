import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import type { DivisionStep, PrototypeEngine } from '@/utils/unifiedArithmeticEngine';
import './potenceBringDown.css';

export type DivisionConvention = 'potence' | 'anglo_bracket' | 'horizontal_equation' | 'partial_quotients';
export type PotenceStage = 'consider' | 'checkpoint' | 'quotient' | 'product' | 'subtract' | 'bring-down' | 'complete';

interface PotenceDivisionRendererProps {
  engine: Extract<PrototypeEngine, { operation: 'division' }>;
  stepIndex: number;
  stage: PotenceStage;
  convention?: DivisionConvention;
}

interface WorkRow {
  kind: 'product' | 'remainder';
  step: DivisionStep;
}

function digits(value: number) {
  return String(value).split('').map(Number);
}

function WorkDigits({ value, end, active }: { value: number; end: number; active: boolean }) {
  const cells = digits(value);
  return cells.map((digit, index) => {
    const column = end + 1 - cells.length + index;
    return (
      <span key={column} data-column={column} style={{ gridColumn: column + 2 }}
        className={cn(active && 'rounded bg-amber-100 text-amber-950')}>
        {digit}
      </span>
    );
  });
}

export function PotenceDivisionRenderer({ engine, stepIndex, stage, convention = 'potence' }: PotenceDivisionRendererProps) {
  const dividendDigits = digits(engine.left);
  const divisorDigits = digits(engine.right);
  const current = engine.steps[stepIndex];
  const includesCurrent = stage !== 'consider' && stage !== 'checkpoint';
  const visibleSteps = engine.steps.filter(step => step.index < stepIndex || (step.index === stepIndex && includesCurrent));
  const quotientDigits = visibleSteps
    .filter(step => !step.omittedLeadingZero && !(stage === 'bring-down' && step.index === stepIndex))
    .map(step => step.quotientDigit);
  const workRows = visibleSteps.flatMap<WorkRow>(step => {
    if (step.omittedLeadingZero) return [];
    const finished = step.index < stepIndex || stage === 'subtract' || stage === 'complete';
    if (finished) return [{ kind: 'product', step }, { kind: 'remainder', step }];
    return stage === 'product' ? [{ kind: 'product', step }] : [];
  });
  const notes = visibleSteps.filter(step => step.omittedLeadingZero);
  const leftCount = dividendDigits.length;
  const rightCount = Math.max(divisorDigits.length, String(engine.quotient).length);
  const dividerColumn = leftCount + 2;
  const leftTracks = `1 / ${dividerColumn}`;
  const rightTracks = `${dividerColumn + 1} / -1`;
  const operationStyle = {
    '--digit': `min(1.75rem, calc((100cqw - 2px) / ${leftCount + rightCount + 0.65}))`,
    '--sign': 'calc(var(--digit) * 0.65)',
    gridTemplateColumns: `var(--sign) repeat(${leftCount}, var(--digit)) 2px repeat(${rightCount}, var(--digit))`,
    gridTemplateRows: `var(--potence-header-row, 2.5rem) minmax(var(--potence-work-row-min, 2rem), auto) ${'auto '.repeat(Math.max(0, workRows.length - 1))}`,
  } as CSSProperties;
  const activeStart = stepIndex + 1 - String(current?.partialDividend ?? '').length;
  const highlightDividend = stage !== 'complete' && (visibleSteps.length > 0 || stage === 'checkpoint');
  const destination = stage === 'bring-down'
    ? workRows.findIndex(row => row.kind === 'remainder' && row.step.index === stepIndex - 1)
    : -1;

  return (
    <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner dark:border-sky-900 dark:bg-sky-950/30" data-testid="potence-division-board" data-convention={convention}>
      <div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200">
        <span>Division posée · {convention}</span><span>{engine.left} ÷ {engine.right}</span>
      </div>
      <div className="rounded-xl bg-white px-3 py-5 font-mono tabular-nums dark:bg-slate-950 sm:px-5">
        <div className="[container-type:inline-size]">
          <div className="mx-auto grid w-max text-[min(1.25rem,var(--digit))]" style={operationStyle} data-testid="potence-structure">
            <div className="row-start-1 grid grid-cols-subgrid items-center text-center" style={{ gridColumn: leftTracks }} data-testid="potence-dividend-row">
              {dividendDigits.map((digit, index) => (
                <span key={index} data-column={index} style={{ gridColumn: index + 2 }} className={cn(
                  'rounded-lg py-1',
                  highlightDividend && index >= activeStart && index <= stepIndex && 'bg-amber-100 text-amber-950',
                )}>{digit}</span>
              ))}
            </div>
            <div className="bg-slate-500" style={{ gridColumn: dividerColumn, gridRow: '1 / -1' }} data-testid="potence-vertical-separator" />
            <div className="row-start-1 grid grid-cols-subgrid items-center text-center font-bold" style={{ gridColumn: rightTracks }} data-testid="potence-divisor">
              {divisorDigits.map((digit, index) => <span key={index}>{digit}</span>)}
            </div>
            <div className="row-start-2 grid grid-cols-subgrid content-start border-t-2 border-slate-500 pt-1 text-center font-bold" style={{ gridColumn: rightTracks }} data-testid="potence-quotient">
              {quotientDigits.map((digit, index) => <span key={index}>{digit}</span>)}
            </div>
            {workRows.map(({ kind, step }, rowIndex) => {
              const isProduct = kind === 'product';
              const next = engine.steps[step.index + 1];
              const lowered = !isProduct && next && next.index <= stepIndex ? next : undefined;
              const animate = stage === 'bring-down' && lowered?.index === stepIndex;
              const active = step.index === stepIndex && stage !== 'complete';
              return (
                <div key={`${kind}-${step.index}`} style={{ gridColumn: leftTracks, gridRow: rowIndex + 2 }}
                  className={cn(
                    'grid grid-cols-subgrid items-center py-0.5 text-center text-[min(1rem,var(--digit))]',
                    !isProduct && 'border-t border-slate-400 font-bold text-emerald-700',
                  )}
                  data-testid={`intermediate-${kind}-${step.index}`}>
                  {isProduct && <span style={{ gridColumn: 1 }}>−</span>}
                  {(isProduct || !lowered || step.remainder !== 0) && (
                    <WorkDigits value={isProduct ? step.product : step.remainder} end={step.index} active={active} />
                  )}
                  {lowered && (
                    <span style={{ gridColumn: lowered.index + 2 }} data-column={lowered.index} data-testid="bring-down-digit"
                      className={cn('text-slate-900 dark:text-slate-100', animate && 'potence-arriving-digit rounded bg-amber-100 text-amber-950')}>
                      {lowered.sourceDigit}
                    </span>
                  )}
                </div>
              );
            })}
            {destination >= 0 && current && (
              <div aria-hidden="true" className="pointer-events-none relative z-10 mb-3 min-h-0 text-amber-700"
                style={{ gridColumn: stepIndex + 2, gridRow: `2 / ${destination + 3}` }} data-testid="bring-down-arrow">
                <svg className="absolute left-0 top-0 h-[calc(100%-0.5rem)] w-full overflow-visible" viewBox="0 0 28 100" preserveAspectRatio="none">
                  <line x1="14" y1="0" x2="14" y2="94" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                  <path d="M 10,91 L 14,100 L 18,91" fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                </svg>
                <svg className="absolute inset-0 h-full w-full overflow-visible motion-reduce:hidden">
                  <text x="50%" y="0%" textAnchor="middle" fill="currentColor" fontSize="16" dominantBaseline="middle" opacity="0">
                    {current.sourceDigit}
                    <animate attributeName="y" from="0%" to="100%" dur="650ms" fill="freeze" />
                    <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.8;1" dur="650ms" fill="freeze" />
                  </text>
                </svg>
              </div>
            )}
          </div>
        </div>
        {notes.map(step => (
          <p key={step.index} className="mt-3 text-center font-sans text-sm text-slate-700 dark:text-slate-200" data-testid={`division-consider-${step.index}`}>
            {step.partialDividend} est plus petit que le diviseur : nous réunissons les chiffres suivants.
          </p>
        ))}
        {stage === 'complete' && (
          <p className="mt-4 text-center font-sans text-sm font-semibold text-emerald-700" data-testid="potence-completion">
            {engine.left} = {engine.right} × {engine.quotient} + {engine.remainder}
          </p>
        )}
      </div>
    </div>
  );
}
