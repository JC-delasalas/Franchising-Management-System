import React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'success' | 'warning' | 'info' | 'danger';

/**
 * Raw DB statuses → human labels + semantic tone.
 * Copy is deliberately non-shaming (CLAUDE.md): "Overdue", "Needs review",
 * never "violation". Colour is never the only signal — the label always shows.
 */
const STATUS: Record<string, { label: string; tone: Tone }> = {
  // orders
  draft: { label: 'Draft', tone: 'neutral' },
  pending_approval: { label: 'Awaiting approval', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  processing: { label: 'Processing', tone: 'info' },
  shipped: { label: 'Shipped', tone: 'info' },
  in_transit: { label: 'In transit', tone: 'info' },
  delivered: { label: 'Delivered', tone: 'success' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  rejected: { label: 'Returned', tone: 'danger' },
  // invoices / billing (internal documents)
  sent: { label: 'Awaiting payment', tone: 'info' },
  paid: { label: 'Paid', tone: 'success' },
  partially_paid: { label: 'Partially paid', tone: 'warning' },
  overdue: { label: 'Overdue', tone: 'danger' },
  void: { label: 'Void', tone: 'neutral' },
  // sales reports
  pending: { label: 'Needs review', tone: 'warning' },
  // branches
  open: { label: 'Open', tone: 'success' },
  construction: { label: 'Opening soon', tone: 'info' },
  closed: { label: 'Closed', tone: 'neutral' },
  temporarily_closed: { label: 'Temporarily closed', tone: 'warning' },
  // purchase orders / contracts
  acknowledged: { label: 'Acknowledged', tone: 'info' },
  received: { label: 'Received', tone: 'success' },
  expired: { label: 'Expired', tone: 'neutral' },
  // generic
  active: { label: 'Active', tone: 'success' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  suspended: { label: 'On hold', tone: 'warning' },
  failed: { label: 'Failed', tone: 'danger' },
  refunded: { label: 'Refunded', tone: 'neutral' },
  under_review: { label: 'Under review', tone: 'warning' },
  submitted: { label: 'Submitted', tone: 'info' },
};

const DOT: Record<Tone, string> = {
  neutral: 'bg-muted-foreground/60',
  success: 'bg-success',
  warning: 'bg-warning',
  info: 'bg-info',
  danger: 'bg-destructive',
};

export const statusMeta = (status?: string | null) =>
  STATUS[(status ?? '').toLowerCase()] ?? {
    label: (status ?? 'Unknown').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
    tone: 'neutral' as Tone,
  };

export const StatusBadge: React.FC<{ status?: string | null; label?: string; className?: string }> = ({
  status,
  label,
  className,
}) => {
  const meta = statusMeta(status);
  return (
    <Badge variant={meta.tone} className={cn('font-medium', className)}>
      <span className={cn('size-1.5 rounded-full', DOT[meta.tone])} aria-hidden="true" />
      {label ?? meta.label}
    </Badge>
  );
};
