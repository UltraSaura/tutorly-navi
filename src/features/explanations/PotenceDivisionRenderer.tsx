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
  const quotientDigits = visibleSteps.filter(step => !step.omittedLeadingZero).map(step => step.quotientDigit);
  const quotient = quotientDigits.length ? quotientDigits.join('') : '';
  const rightDigits = Math.max(String(engine.right).length, String(engine.quotient).length, 1);
  const workColumns = { gridTemplateColumns: `repeat(${dividendDigits.length}, minmax(1.8rem, 2.5rem))` };
  const operationColumns = { gridTemplateColumns: `repeat(${dividendDigits.length}, minmax(1.8rem, 2.5rem)) 0.4rem repeat(${rightDigits}, minmax(1.8rem, 2.5rem))` };
  const rightColumns = { gridTemplateColumns: `repeat(${rightDigits}, minmax(1.8rem, 2.5rem))` };
  const currentPartialDigits = current ? String(current.partialDividend).split('').map(Number) : [];
  const rightAlignedDigits = (value: string) => Array.from({ length: rightDigits }, (_, index) => value[index - (rightDigits - value.length)] ?? '');

  return <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 shadow-inner dark:border-sky-900 dark:bg-sky-950/30" data-testid="potence-division-board" data-convention={convention}>
    <div className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200"><span>Division posée · {convention}</span><span>{engine.left} ÷ {engine.right}</span></div>
    <div className="mx-auto max-w-full overflow-x-auto rounded-xl bg-white px-3 py-5 font-mono text-xl dark:bg-slate-950 sm:px-5">
      <div className="mx-auto w-max">
      <div className="grid items-end" style={operationColumns} data-testid="potence-structure">
        <div className="grid min-w-0" style={workColumns} data-testid="potence-dividend-row">{dividendDigits.map((digit, index) => <span key={index} className={cn('flex min-h-10 items-center justify-center', current?.sourceDigit === digit && current.index === stepIndex && index >= dividendDigits.length - currentPartialDigits.length && 'rounded-lg bg-amber-100 text-amber-950')}>{digit}</span>)}</div>
        <div className="h-12 w-0.5 justify-self-center border-l-2 border-slate-500" data-testid="potence-vertical-separator" />
        <div className="grid min-h-10 items-center font-bold" style={rightColumns} data-testid="potence-divisor">{rightAlignedDigits(String(engine.right)).map((digit, index) => <span key={index} className="text-center">{digit}</span>)}</div>
      </div>
      <div className="grid" style={operationColumns} data-testid="potence-quotient-row">
        <div />
        <div className="h-12 w-0.5 justify-self-center border-l-2 border-slate-500" />
        <div className="grid border-t-2 border-slate-500 pt-2 font-bold" style={rightColumns} data-testid="potence-quotient">{rightAlignedDigits(quotient).map((digit, index) => <span key={index} className="text-center">{digit}</span>)}</div>
      </div>
      <div className="mt-1 space-y-2" data-testid="potence-work-area">
        {visibleSteps.map(step => <DivisionWorkStep key={step.index} step={step} current={step.index === stepIndex} stage={step.index === stepIndex ? stage : 'subtract'} columns={dividendDigits.length} />)}
      </div>
      {stage === 'complete' && <p className="mt-4 text-center text-sm font-sans font-semibold text-emerald-700" data-testid="potence-completion">{engine.left} = {engine.right} × {engine.quotient} + {engine.remainder}</p>}
      </div>
    </div>
  </div>;
}

function DivisionWorkStep({ step, current, stage, columns }: { step: DivisionStep; current: boolean; stage: PotenceStage | 'subtract'; columns: number }) {
  if (step.omittedLeadingZero) return <p className={cn('pl-2 text-sm font-sans text-slate-700 dark:text-slate-200', current && 'rounded-lg bg-amber-100 p-2 text-amber-950')} data-testid={`division-consider-${step.index}`}>{step.partialDividend} est plus petit que le diviseur : nous réunissons les chiffres suivants.</p>;
  const partialDigits = String(step.partialDividend).split('').map(Number);
  const productDigits = String(step.product).split('').map(Number);
  const remainderDigits = String(step.remainder).split('').map(Number);
  const grid = { gridTemplateColumns: `repeat(${columns}, minmax(1.8rem, 2.5rem))` };
  return <div className={cn('space-y-1', current && 'rounded-lg bg-sky-50 p-1 dark:bg-sky-950/20')} data-testid={`division-step-${step.index}`}>
    <div className="grid text-center text-base" style={grid} data-testid={`partial-dividend-${step.index}`}>{Array.from({ length: columns }, (_, index) => <span key={index}>{partialDigits[index - (columns - partialDigits.length)] ?? ''}</span>)}</div>
    {(stage === 'product' || stage === 'subtract' || stage === 'complete' || !current) && <div className="grid text-center text-base" style={grid} data-testid={`intermediate-product-${step.index}`}><span className="text-sm">−</span>{Array.from({ length: columns - 1 }, (_, index) => <span key={index}>{productDigits[index - (columns - productDigits.length - 1)] ?? ''}</span>)}</div>}
    {(stage === 'subtract' || stage === 'complete' || !current) && <><div className="border-b border-slate-400" /><div className="grid text-center text-base font-bold text-emerald-700" style={grid} data-testid={`intermediate-remainder-${step.index}`}>{Array.from({ length: columns }, (_, index) => <span key={index}>{remainderDigits[index - (columns - remainderDigits.length)] ?? ''}</span>)}</div></>}
    {current && stage === 'bring-down' && <span className="inline-block text-sm font-sans text-amber-800 motion-safe:animate-bounce" data-testid="bring-down-digit">↓ {step.sourceDigit}</span>}
  </div>;
}
