import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ScrollText } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, integer, manilaISODate, peso, pesoWhole, plural } from '@/lib/format';
import { poStatus, usePurchaseOrders, useSuppliers } from '@/components/suppliers/supplier-data';

type View = 'open' | 'received' | 'all';
const OPEN = (s: string) => !['received', 'cancelled'].includes(s);

const PurchaseOrdersPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const view = (['open', 'received', 'all'].includes(params.get('view') ?? '') ? params.get('view') : 'open') as View;
  const pos = usePurchaseOrders();
  const suppliers = useSuppliers();
  const supplierById = useMemo(() => new Map((suppliers.data ?? []).map((s) => [s.id, s])), [suppliers.data]);
  const today = manilaISODate();

  const all = pos.data ?? [];
  const open = all.filter((p) => OPEN(p.status));
  const late = open.filter((p) => p.expected_delivery_date && p.expected_delivery_date < today && p.status !== 'draft');
  const rows = view === 'open' ? open : view === 'received' ? all.filter((p) => p.status === 'received') : all;
  const total = rows.reduce((n, p) => n + Number(p.total_amount), 0);

  return (
    <>
      <PageHeader
        title="Purchase orders"
        description="Head office orders to suppliers for network stock."
        actions={
          <Segmented
            label="Show"
            value={view}
            onChange={(v) => setParams({ view: v }, { replace: true })}
            options={[
              { value: 'open', label: 'Open' },
              { value: 'received', label: 'Received' },
              { value: 'all', label: 'All' },
            ]}
          />
        }
      />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi label="Open purchase orders" period="Not yet received" loading={pos.isLoading} value={integer(open.length)} />
          <Kpi label="Open order value" period="Not yet received" loading={pos.isLoading} value={pesoWhole(open.reduce((n, p) => n + Number(p.total_amount), 0))} />
          <Kpi label="Past expected delivery" period="Sent, not yet received" loading={pos.isLoading} value={integer(late.length)} hint={late.length ? 'Follow up with supplier' : 'All on schedule'} />
        </div>

        <Panel title={view === 'open' ? 'Open purchase orders' : view === 'received' ? 'Received purchase orders' : 'All purchase orders'} description={pos.data ? plural(rows.length, 'order') : undefined}>
          {pos.isError ? (
            <ErrorState title="We couldn't load purchase orders." onRetry={() => pos.refetch()} />
          ) : pos.isLoading ? (
            <RowsSkeleton rows={4} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={ScrollText}
              title={view === 'open' ? 'No open purchase orders' : 'No purchase orders here'}
              action={view !== 'all' ? { label: 'Show all orders', onClick: () => setParams({ view: 'all' }, { replace: true }) } : undefined}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>PO no.</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead className="hidden lg:table-cell">Notes</TableHead>
                  <TableHead>Ordered</TableHead>
                  <TableHead>Expected</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount (₱)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => {
                  const s = p.supplier_id ? supplierById.get(p.supplier_id) : undefined;
                  const isLate = late.some((l) => l.id === p.id);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        <Link to={`/suppliers/purchase-orders/${p.id}`} className="hover:underline">
                          {p.po_number}
                        </Link>
                      </TableCell>
                      <TableCell className="font-medium">{s?.name ?? '—'}</TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">{p.notes ?? '—'}</TableCell>
                      <TableCell className="num whitespace-nowrap">{date(p.order_date)}</TableCell>
                      <TableCell className="num whitespace-nowrap">{date(p.expected_delivery_date)}</TableCell>
                      <TableCell>{isLate ? <StatusBadge status="overdue" label="Past expected date" /> : <StatusBadge {...poStatus(p.status)} />}</TableCell>
                      <TableCell className="num text-right">{peso(p.total_amount)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter>
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6} className="font-semibold">
                    Total
                  </TableCell>
                  <TableCell className="num text-right font-semibold">{peso(total)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </Panel>
      </PageBody>
    </>
  );
};

export default PurchaseOrdersPage;
