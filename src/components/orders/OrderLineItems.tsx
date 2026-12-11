import React from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { integer, peso } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Head office = franchisor or admin. Everyone else is scoped to their branches by RLS. */
export const useIsHeadOffice = () => {
  const { role } = useAuth();
  return role === 'franchisor' || role === 'admin';
};

export interface LineItem {
  id: string;
  quantity: number;
  unit_price: number | null;
  line_total: number | null;
  delivered_quantity?: number | null;
  products?: { name?: string | null; sku?: string | null; unit_of_measure?: string | null } | null;
}

export interface OrderTotals {
  subtotal?: number | null;
  tax_amount?: number | null;
  shipping_amount?: number | null;
  discount_amount?: number | null;
  total_amount?: number | null;
}

/** Number of units across all lines (lines × quantity). */
export const unitCount = (items?: { quantity: number }[] | null) =>
  (items ?? []).reduce((n, i) => n + (Number(i.quantity) || 0), 0);

/**
 * Line items with the order's own stored totals in the footer.
 * Totals come from the order row (not re-computed) so the screen matches what was submitted.
 */
export const OrderLineItemsTable: React.FC<{
  items: LineItem[];
  totals: OrderTotals;
  showDelivered?: boolean;
  compact?: boolean;
}> = ({ items, totals, showDelivered, compact }) => {
  const cell = compact ? 'py-2' : undefined;
  const extra = [
    { label: 'Subtotal', value: totals.subtotal, show: true },
    { label: 'Tax', value: totals.tax_amount, show: true },
    { label: 'Delivery fee', value: totals.shipping_amount, show: true },
    { label: 'Discount', value: totals.discount_amount ? -Math.abs(Number(totals.discount_amount)) : 0, show: !!Number(totals.discount_amount) },
  ].filter((r) => r.show);
  const span = showDelivered ? 4 : 3;

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Product</TableHead>
          <TableHead className="text-right">Qty</TableHead>
          {showDelivered && <TableHead className="text-right">Received</TableHead>}
          <TableHead className="text-right">Unit price (₱)</TableHead>
          <TableHead className="text-right">Amount (₱)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.length === 0 ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={span + 1} className="py-6 text-center text-sm text-muted-foreground">
              No line items on this order.
            </TableCell>
          </TableRow>
        ) : (
          items.map((it) => (
            <TableRow key={it.id}>
              <TableCell className={cn('min-w-0', cell)}>
                <div className="font-medium">{it.products?.name ?? 'Product no longer in catalog'}</div>
                {it.products?.sku && (
                  <div className="font-mono text-2xs text-muted-foreground whitespace-nowrap">{it.products.sku}</div>
                )}
              </TableCell>
              <TableCell className={cn('num whitespace-nowrap text-right', cell)}>
                {integer(it.quantity)}
                {it.products?.unit_of_measure && (
                  <span className="ml-1 text-xs text-muted-foreground">{it.products.unit_of_measure}</span>
                )}
              </TableCell>
              {showDelivered && (
                <TableCell className={cn('num text-right', cell)}>
                  {it.delivered_quantity === null || it.delivered_quantity === undefined ? '—' : integer(it.delivered_quantity)}
                </TableCell>
              )}
              <TableCell className={cn('num text-right', cell)}>{peso(it.unit_price)}</TableCell>
              <TableCell className={cn('num text-right', cell)}>{peso(it.line_total ?? Number(it.unit_price) * it.quantity)}</TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
      <TableFooter className="bg-transparent">
        {extra.map((r) => (
          <TableRow key={r.label} className="border-0 hover:bg-transparent">
            <TableCell colSpan={span} className="py-1.5 text-right text-sm font-normal text-muted-foreground">
              {r.label}
            </TableCell>
            <TableCell className="num py-1.5 text-right font-normal">
              {Number(r.value) < 0 ? `−${peso(Math.abs(Number(r.value)))}` : peso(r.value)}
            </TableCell>
          </TableRow>
        ))}
        <TableRow className="border-t hover:bg-transparent">
          <TableCell colSpan={span} className="text-right font-semibold">
            Order total
          </TableCell>
          <TableCell className="num text-right font-semibold">{peso(totals.total_amount)}</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
};
