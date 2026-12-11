import React, { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useRealTimeSales } from '@/hooks/useRealTimeSales';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { date, dateTime, integer, manilaISODate, peso } from '@/lib/format';

/**
 * Daily sales report (manual entry). Business rules:
 * - Every submitted report starts as "Needs review" (DB trigger forces status = pending);
 *   only head office approves or returns it. Approved reports feed royalty estimates.
 * - Submitted reports are never edited or deleted here — corrections go through head office.
 * NOTE: the insert itself lives in useRealTimeSales (verified); this page is presentation.
 */
type PaymentMethod = 'cash' | 'card' | 'digital';

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Mostly cash' },
  { value: 'card', label: 'Mostly card' },
  { value: 'digital', label: 'Mostly GCash, Maya or other e-wallet' },
];

const emptyForm = () => ({
  sale_date: manilaISODate(),
  total_amount: '',
  items_sold: [{ product_id: '', product_name: '', quantity: 1, unit_price: 0, total_price: 0 }],
  payment_method: 'cash' as PaymentMethod,
  customer_count: 1,
  notes: '',
});

const SalesUpload = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { uploadSales, isUploading } = useRealTimeSales();
  const amountRef = useRef<HTMLInputElement>(null);

  const locationId = user?.metadata?.primary_location_id;

  const { data: branch } = useQuery({
    queryKey: ['sales-branch', locationId],
    enabled: !!locationId,
    queryFn: async () => {
      const { data } = await supabase.from('franchise_locations').select('name, location_code').eq('id', locationId).maybeSingle();
      return data;
    },
  });

  // Latest submitted sales reports for this branch, with their review status
  const {
    data: recentReports = [],
    isLoading: reportsLoading,
    isError: reportsError,
    refetch: refetchReports,
  } = useQuery({
    queryKey: ['recent-sales-reports', locationId],
    enabled: !!locationId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales_records')
        .select('id, sale_date, total_amount, customer_count, status, created_at')
        .eq('franchise_location_id', locationId)
        .order('sale_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(8);
      if (error) throw error;
      return data ?? [];
    },
  });

  const [salesData, setSalesData] = useState(emptyForm);
  const [amountError, setAmountError] = useState<string | null>(null);

  const validateAmount = (v: string) => {
    const n = Number(v);
    if (!v.trim()) return 'Enter the gross sales for the day.';
    if (!Number.isFinite(n) || n < 0) return 'Enter an amount in pesos, e.g. 12500.50';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateAmount(salesData.total_amount);
    setAmountError(err);
    if (err) {
      amountRef.current?.focus();
      return;
    }

    const salesUpload = {
      ...salesData,
      total_amount: parseFloat(salesData.total_amount),
      location_id: user?.metadata?.primary_location_id || '',
      items_sold: salesData.items_sold.map((item) => ({
        ...item,
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
        total_price: Number(item.quantity) * Number(item.unit_price),
      })),
    };

    // Clear the form only once the report is saved, so nothing typed is lost on an error.
    uploadSales(salesUpload, {
      onSuccess: () => {
        setSalesData(emptyForm());
        queryClient.invalidateQueries({ queryKey: ['recent-sales-reports', locationId] });
      },
    });
  };

  return (
    <>
      <PageHeader
        title="Submit sales report"
        description="Report your branch's sales for one day. Head office reviews each report before it counts toward your royalty estimate."
        meta={
          branch ? (
            <span>
              Branch: <span className="font-medium text-foreground">{branch.name}</span>
              {branch.location_code && <span className="font-mono"> · {branch.location_code}</span>}
            </span>
          ) : undefined
        }
      />

      <PageBody>
        <div className="grid items-start gap-6 xl:grid-cols-5">
          <Panel title="Daily sales" description="All fields except notes are required." className="xl:col-span-3">
            <form onSubmit={handleSubmit} noValidate className="space-y-5 p-4 sm:p-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sale-date">Sales date</Label>
                  <Input
                    id="sale-date"
                    type="date"
                    max={manilaISODate()}
                    value={salesData.sale_date}
                    onChange={(e) => setSalesData({ ...salesData, sale_date: e.target.value })}
                    required
                  />
                  <p className="text-xs text-muted-foreground">The day the sales happened, not today's date.</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="gross-sales">Gross sales</Label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden="true">
                      ₱
                    </span>
                    <Input
                      id="gross-sales"
                      ref={amountRef}
                      inputMode="decimal"
                      placeholder="0.00"
                      className="num pl-7 text-right"
                      value={salesData.total_amount}
                      aria-invalid={!!amountError}
                      aria-describedby="gross-sales-help"
                      onChange={(e) => setSalesData({ ...salesData, total_amount: e.target.value.replace(/[^\d.]/g, '') })}
                      onBlur={(e) => amountError && setAmountError(validateAmount(e.target.value))}
                      required
                    />
                  </div>
                  <p id="gross-sales-help" className={amountError ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
                    {amountError ?? 'Total sales for the day, as shown on your POS or sales book.'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="transactions">Number of transactions</Label>
                  <Input
                    id="transactions"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    className="num"
                    value={salesData.customer_count}
                    onChange={(e) => setSalesData({ ...salesData, customer_count: parseInt(e.target.value) || 1 })}
                    required
                  />
                  <p className="text-xs text-muted-foreground">Receipts or orders served that day.</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="payment-method">Main payment method</Label>
                  <Select
                    value={salesData.payment_method}
                    onValueChange={(v) => setSalesData({ ...salesData, payment_method: v as PaymentMethod })}
                  >
                    <SelectTrigger id="payment-method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">How most customers paid that day.</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notes">
                  Notes <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="notes"
                  placeholder="e.g. Closed early for a brownout; mall sale day; large catering order"
                  value={salesData.notes}
                  onChange={(e) => setSalesData({ ...salesData, notes: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  After you submit, the report shows as <span className="font-medium text-foreground">Needs review</span> until head office checks it.
                </p>
                <Button type="submit" disabled={isUploading} className="shrink-0">
                  {isUploading ? 'Submitting…' : 'Submit sales report'}
                </Button>
              </div>
            </form>
          </Panel>

          <div className="min-w-0 space-y-6 xl:col-span-2">
            <Panel title="Recent reports" description="Your latest submissions and their review status.">
              {reportsLoading ? (
                <RowsSkeleton rows={5} />
              ) : reportsError ? (
                <ErrorState title="We couldn't load your recent reports." onRetry={() => refetchReports()} />
              ) : recentReports.length === 0 ? (
                <EmptyState compact icon={FileText} title="No reports yet" description="Your submitted sales reports will show here." />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sales date</TableHead>
                      <TableHead className="text-right">Gross sales (₱)</TableHead>
                      <TableHead className="hidden text-right 2xl:table-cell">Transactions</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentReports.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="num whitespace-nowrap" title={`Submitted ${dateTime(r.created_at)}`}>
                          {date(r.sale_date, { month: 'short', day: 'numeric', weekday: 'short' })}
                        </TableCell>
                        <TableCell className="num whitespace-nowrap text-right">{peso(r.total_amount)}</TableCell>
                        <TableCell className="num hidden text-right text-muted-foreground 2xl:table-cell">{integer(r.customer_count)}</TableCell>
                        <TableCell>
                          <StatusBadge status={r.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Panel>

            <Panel title="Good to know">
              <ul className="space-y-2 p-4 text-sm text-muted-foreground">
                <li>Submit one report per day, ideally after closing.</li>
                <li>Include all channels: walk-in, delivery apps and pickup.</li>
                <li>If head office returns a report, submit a corrected one for the same date.</li>
                <li>To correct a report that is already submitted, open a support request.</li>
              </ul>
            </Panel>
          </div>
        </div>
      </PageBody>
    </>
  );
};

export default SalesUpload;
