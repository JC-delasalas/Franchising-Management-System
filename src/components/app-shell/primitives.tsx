import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPct } from '@/lib/format';
import { Button } from '@/components/ui/button';

/**
 * KPI tile. Rule: every KPI states its period and, where possible, a comparison.
 * Direction icon + sign carry meaning, not colour alone.
 */
export const Kpi: React.FC<{
  label: string;
  value: React.ReactNode;
  period?: string;
  change?: number | null;
  /** Some metrics are better when lower (e.g. overdue balance). */
  inverse?: boolean;
  hint?: React.ReactNode;
  loading?: boolean;
  href?: string;
}> = ({ label, value, period, change, inverse, hint, loading, href }) => {
  const dir = change === null || change === undefined ? 0 : change > 0.05 ? 1 : change < -0.05 ? -1 : 0;
  const good = inverse ? dir < 0 : dir > 0;
  const Icon = dir > 0 ? ArrowUpRight : dir < 0 ? ArrowDownRight : Minus;
  const body = (
    <>
      <p className="truncate text-[13px] font-medium text-muted-foreground">{label}</p>
      {loading ? (
        <div className="mt-2 h-8 w-32 animate-pulse rounded bg-muted" />
      ) : (
        <p className="num mt-1.5 text-[26px] font-semibold leading-none tracking-tight text-foreground">{value}</p>
      )}
      <div className="mt-2.5 flex min-h-[18px] items-center gap-2 text-xs">
        {change !== undefined && !loading && (
          <span
            className={cn(
              'num inline-flex items-center gap-0.5 font-medium',
              dir === 0 ? 'text-muted-foreground' : good ? 'text-success' : 'text-destructive'
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {formatPct(change ?? null)}
          </span>
        )}
        {(period || hint) && (
          <span className="truncate text-muted-foreground">{[period, hint].filter(Boolean).join(' · ')}</span>
        )}
      </div>
    </>
  );
  const cls = 'block rounded-lg border bg-card p-4 shadow-xs';
  return href ? (
    <Link to={href} className={cn(cls, 'transition-colors hover:border-border-strong')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
};

export const Panel: React.FC<{
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  footer?: React.ReactNode;
}> = ({ title, description, actions, children, className, bodyClassName, footer }) => (
  <section className={cn('flex min-w-0 flex-col rounded-lg border bg-card shadow-xs', className)}>
    <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
    <div className={cn('min-w-0 flex-1', bodyClassName)}>{children}</div>
    {footer && <footer className="border-t px-4 py-2.5 text-xs text-muted-foreground">{footer}</footer>}
  </section>
);

export const EmptyState: React.FC<{
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: { label: string; href?: string; onClick?: () => void };
  compact?: boolean;
}> = ({ icon: Icon, title, description, action, compact }) => (
  <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-8' : 'px-6 py-14')}>
    {Icon && (
      <div className="mb-3 grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden="true" />
      </div>
    )}
    <p className="text-sm font-medium">{title}</p>
    {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
    {action && (
      <div className="mt-4">
        {action.href ? (
          <Button asChild size="sm" variant="outline">
            <Link to={action.href}>{action.label}</Link>
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={action.onClick}>
            {action.label}
          </Button>
        )}
      </div>
    )}
  </div>
);

export const ErrorState: React.FC<{ title?: string; onRetry?: () => void }> = ({
  title = "We couldn't load this section.",
  onRetry,
}) => (
  <div role="alert" className="flex flex-col items-center px-6 py-10 text-center">
    <p className="text-sm font-medium">{title}</p>
    <p className="mt-1 text-sm text-muted-foreground">Check your connection, then try again.</p>
    {onRetry && (
      <Button size="sm" variant="outline" className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    )}
  </div>
);

export const RowsSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="divide-y" aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 px-4 py-3">
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
        <div className="ml-auto h-4 w-20 animate-pulse rounded bg-muted" />
      </div>
    ))}
  </div>
);

/** Small segmented control for period selection (state is lifted to the URL by callers). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border bg-muted/60 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-7 rounded px-2.5 text-xs font-medium text-muted-foreground transition-colors',
            value === o.value ? 'bg-card text-foreground shadow-xs' : 'hover:text-foreground'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
