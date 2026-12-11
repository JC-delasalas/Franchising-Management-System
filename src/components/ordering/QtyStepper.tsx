import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Compact quantity stepper used across ordering screens (catalog, cart, quick reorder).
 * Purely presentational: callers own the quantity and decide what a change means.
 */
export const QtyStepper: React.FC<{
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number | null;
  disabled?: boolean;
  label: string;
  className?: string;
}> = ({ value, onChange, min = 0, max, disabled, label, className }) => {
  const atMin = value <= min;
  const atMax = max != null && value >= max;
  const btn =
    'grid size-8 place-items-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex h-8 items-stretch overflow-hidden rounded-md border bg-card', className)}
    >
      <button
        type="button"
        className={cn(btn, 'border-r')}
        onClick={() => onChange(value - 1)}
        disabled={disabled || atMin}
        aria-label={`Decrease ${label}`}
      >
        <Minus className="size-3.5" aria-hidden="true" />
      </button>
      <span className="num grid min-w-10 place-items-center px-2 text-sm font-medium" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={cn(btn, 'border-l')}
        onClick={() => onChange(value + 1)}
        disabled={disabled || atMax}
        aria-label={`Increase ${label}`}
      >
        <Plus className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};

export default QtyStepper;
