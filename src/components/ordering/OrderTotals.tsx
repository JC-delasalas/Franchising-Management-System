import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { peso } from '@/lib/format';

/**
 * Itemized order totals (subtotal → shipping → VAT → total). Kept itemized on purpose:
 * one opaque total is how billing disputes start.
 */
export const OrderTotals: React.FC<{
  subtotal: number;
  shipping: number;
  vat: number;
  total: number;
  vatLabel?: string;
  className?: string;
}> = ({ subtotal, shipping, vat, total, vatLabel = 'VAT (12%)', className }) => (
  <dl className={cn('space-y-2 text-sm', className)}>
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">Subtotal</dt>
      <dd className="num">{peso(subtotal)}</dd>
    </div>
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">Shipping</dt>
      <dd className="num">{Number(shipping) === 0 ? 'Free' : peso(shipping)}</dd>
    </div>
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{vatLabel}</dt>
      <dd className="num">{peso(vat)}</dd>
    </div>
    <div className="flex justify-between gap-4 border-t pt-3 text-base font-semibold">
      <dt>Total</dt>
      <dd className="num">{peso(total)}</dd>
    </div>
  </dl>
);

/** Inline notice for cart issues. Tone pairs with an icon; copy carries the meaning. */
export const Notice: React.FC<{
  tone?: 'warning' | 'info';
  title?: string;
  items?: string[];
  children?: React.ReactNode;
  className?: string;
}> = ({ tone = 'info', title, items, children, className }) => {
  const Icon = tone === 'warning' ? AlertTriangle : Info;
  return (
    <div
      role={tone === 'warning' ? 'alert' : undefined}
      className={cn(
        'flex gap-3 rounded-lg border px-4 py-3 text-sm',
        tone === 'warning' ? 'border-warning/30 bg-warning-soft' : 'border-info/25 bg-info-soft',
        className
      )}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', tone === 'warning' ? 'text-warning' : 'text-info')} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-medium">{title}</p>}
        {items && items.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-4 text-foreground/80">
            {items.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        )}
        {children && <div className="text-foreground/80">{children}</div>}
      </div>
    </div>
  );
};
