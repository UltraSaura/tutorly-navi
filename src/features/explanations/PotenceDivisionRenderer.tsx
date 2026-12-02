import type { CSSProperties } from 'react';
import type { PrototypeEngine, DivisionStep } from '@/utils/unifiedArithmeticEngine';
import { cn } from '@/lib/utils';

export type DivisionConvention = 'potence' | 'anglo_bracket' | 'horizontal_equation' | 'partial_quotients';
export type PotenceStage = 'consider' | 'checkpoint' | 'quotient' | 'product' | 'subtract' | 'bring-down' | 'complete';

interface PotenceDivisionRendererProps {
  engine: Extract<PrototypeEngine, { operation: 'division' }>;
  stepIndex: number;
  stage: PotenceStage;
  convention?: DivisionConvention;
}

function digits(value: number) {
  return String(value).split('').map(Number);
}

export function PotenceDivisionRenderer({ engine, stepIndex, stage, convention = 'potence' }: PotenceDivisionRendererProps) {
  const dividendDigits = digits(engine.left);
  const current = engine.steps[stepIndex];
  const includesCurrent = stage !== 'consider' && stage !== 'checkpoint';
  const visibleSteps = engine.steps.filter(step => step.index < stepIndex || (step.index === stepIndex && includesCurrent));
  const quotientDigits = visibleSteps
    .filter(step => !step.omittedLeadingZero && !(stage === 'bring-down' && step.index === stepIndex))
    .map(step => step.quotientDigit);
  const divisorDigits = digits(engine.right);
  const rightCount = Math.max(divisorDigits.length, String(engine.quotient).length);
  const leftCount = dividendDigits.length;
  const operationStyle = {
    '--digit': `min(1.75rem, calc((100cqw - 2px) / ${leftCount + rightCount + 0.65}))`,
    '--sign': 'calc(var(--digit) * 0.65)',
    '--left': `calc(var(--sign) + var(--digit) * ${leftCount})`,
    gridTemplateColumns: `var(--left) 2px calc(var(--digit) * ${rightCount})`,
  } as CSSProperties;
  const rightColumns = { gridTemplateColumns: `repeat(${rightCount}, var(--digit))` };
  const activeStart = stepIndex + 1 - String(current?.partialDividend ?? '').length;

  return <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner dark:border-sky-900 dark:bg-sky-950/30" data-testid="potence-division-board" data-convention={convention}>
    <div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200"><span>Division posée · {convention}</span><span>{engine.left} ÷ {engine.right}</span></div>
    <div className="relative rounded-xl bg-white px-3 py-5 font-mono tabular-nums dark:bg-slate-950 sm:px-5">
      <div className="[container-type:inline-size]">
        <div className="mx-auto grid w-max text-[min(1.25rem,var(--digit))]" style={operationStyle} data-testid="potence-structure">
          <div className="col-start-1 row-start-1 grid min-h-10 items-center text-center" style={workColumns(leftCount)} data-testid="potence-dividend-row">
            {dividendDigits.map((digit, index) => (
              <span key={index} data-column={index} style={{ gridColumn: index + 2 }} className={cn(
                'rounded-lg py-1',
                visibleSteps.length > 0 && index >= activeStart && index <= stepIndex && 'bg-amber-100 text-amber-950',
              )}>{digit}</span>
            ))}
          </div>
          <div className="col-start-2 row-span-2 row-start-1 bg-slate-500" data-testid="potence-vertical-separator" />
          <div className="col-start-3 row-start-1 grid min-h-10 items-center text-center font-bold" style={rightColumns} data-testid="potence-divisor">
            {divisorDigits.map((digit, index) => <span key={index}>{digit}</span>)}
          </div>
          <div className="col-start-3 row-start-2 min-h-8 border-t-2 border-slate-500" data-testid="potence-quotient-row">
            <div className="grid pt-1 text-center font-bold" style={rightColumns} data-testid="potence-quotient">
              {quotientDigits.map((digit, index) => <span key={index}>{digit}</span>)}
            </div>
          </div>
          <div className="col-span-3 row-start-3 mt-1 min-w-0 space-y-2" data-testid="potence-work-area">
            {visibleSteps.map(step => <DivisionWorkStep key={step.index} step={step} current={step.index === stepIndex} stage={step.index === stepIndex ? stage : 'subtract'} columns={leftCount} />)}
          </div>
        </div>
      </div>
      {stage === 'complete' && <p className="mt-4 text-center text-sm font-sans font-semibold text-emerald-700" data-testid="potence-completion">{engine.left} = {engine.right} × {engine.quotient} + {engine.remainder}</p>}
    </div>
  </div>;
}

function workColumns(columns: number) {
  return { gridTemplateColumns: `var(--sign) repeat(${columns}, var(--digit))` };
}

function WorkDigits({ value, end }: { value: number; end: number }) {
  const cells = digits(value);
  return cells.map((digit, index) => {
    const column = end + 1 - cells.length + index;
    return <span key={column} data-column={column} style={{ gridColumn: column + 2 }}>{digit}</span>;
  });
}

function DivisionWorkStep({ step, current, stage, columns }: { step: DivisionStep; current: boolean; stage: PotenceStage; columns: number }) {
  if (step.omittedLeadingZero) return <p className={cn('pl-2 text-sm font-sans text-slate-700 dark:text-slate-200', current && 'rounded-lg bg-amber-100 p-2 text-amber-950')} data-testid={`division-consider-${step.index}`}>{step.partialDividend} est plus petit que le diviseur : nous réunissons les chiffres suivants.</p>;
  const grid = workColumns(columns);
  const showRemainder = stage === 'subtract' || stage === 'complete' || !current;
  return <div className={cn('w-[var(--left)] space-y-1 text-center text-[min(1rem,var(--digit))]', current && 'rounded-lg bg-sky-50 dark:bg-sky-950/20')} data-testid={`division-step-${step.index}`}>
    <div className="grid" style={grid} data-testid={`partial-dividend-${step.index}`}><WorkDigits value={step.partialDividend} end={step.index} /></div>
    {(stage === 'product' || showRemainder) && (
      <div className="grid" style={grid} data-testid={`intermediate-product-${step.index}`}>
        <span style={{ gridColumn: 1 }}>−</span>
        <WorkDigits value={step.product} end={step.index} />
      </div>
    )}
    {showRemainder && <>
      <div className="border-b border-slate-400" />
      <div className="grid font-bold text-emerald-700" style={grid} data-testid={`intermediate-remainder-${step.index}`}><WorkDigits value={step.remainder} end={step.index} /></div>
    </>}
    {current && stage === 'bring-down' && <div className="grid" style={grid}>
      <span className="text-amber-800 motion-safe:animate-bounce" style={{ gridColumn: step.index + 2, fontSize: 'min(0.875rem, calc(var(--digit) * 0.75))' }} data-column={step.index} data-testid="bring-down-digit">↓{step.sourceDigit}</span>
    </div>}
  </div>;
}
