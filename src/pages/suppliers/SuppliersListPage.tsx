import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Package, Plus, Search, Truck } from 'lucide-react';
import { useSupplierPermissions } from '@/components/auth/SupplierRouteGuard';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { integer, manilaISODate, plural } from '@/lib/format';
import {
  latestBySupplier,
  pct,
  rating,
  supplierTypeLabel,
  useContracts,
  usePerformance,
  usePurchaseOrders,
  useSuppliers,
  isContractInForce,
} from '@/components/suppliers/supplier-data';

const SuppliersListPage: React.FC = () => {
  const { hasSupplierWrite } = useSupplierPermissions();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? 'all';

  const suppliers = useSuppliers();
  const performance = usePerformance();
  const contracts = useContracts();
  const pos = usePurchaseOrders();

  const perfBy = useMemo(() => latestBySupplier(performance.data), [performance.data]);
  const today = manilaISODate();

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (!v || v === 'all') next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: true });
  };

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (suppliers.data ?? []).filter(
      (s) =>
        (status === 'all' || s.status === status) &&
        (!needle ||
          s.name.toLowerCase().includes(needle) ||
          (s.code ?? '').toLowerCase().includes(needle) ||
          (s.contact_name ?? '').toLowerCase().includes(needle))
    );
  }, [suppliers.data, q, status]);

  const openPos = (pos.data ?? []).filter((p) => !['received', 'cancelled'].includes(p.status));
  const activeContracts = (contracts.data ?? []).filter((c) => isContractInForce(c, today));
  const avgOnTime = (() => {
    const vals = [...perfBy.values()].map((p) => Number(p.on_time_delivery_rate)).filter((n) => Number.isFinite(n));
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  })();
  const filtered = q || status !== 'all';

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Approved suppliers for the network. Branches order through head office; they cannot add or change suppliers."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/suppliers/products">
                <Package aria-hidden="true" />
                Supplier products
              </Link>
            </Button>
            {hasSupplierWrite && (
              <Button asChild size="sm">
                <Link to="/suppliers/create">
                  <Plus aria-hidden="true" />
                  Add supplier
                </Link>
              </Button>
            )}
          </>
        }
      />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi
            label="Active suppliers"
            period="Current"
            loading={suppliers.isLoading}
            value={integer((suppliers.data ?? []).filter((s) => s.status === 'active').length)}
            hint={suppliers.data ? `of ${plural(suppliers.data.length, 'supplier')}` : undefined}
          />
          <Kpi
            label="Open purchase orders"
            period="Not yet received"
            loading={pos.isLoading}
            value={integer(openPos.length)}
            href="/suppliers/purchase-orders"
          />
          <Kpi
            label="Active contracts"
            period="As of today"
            loading={contracts.isLoading}
            value={integer(activeContracts.length)}
            href="/suppliers/contracts"
          />
          <Kpi
            label="Average on-time delivery"
            period="Latest review period"
            loading={performance.isLoading}
            value={pct(avgOnTime)}
            href="/suppliers/performance"
          />
        </div>

        <Panel
          title="Supplier directory"
          description={suppliers.data ? `${plural(rows.length, 'supplier')}${filtered ? ' match your filters' : ''}` : undefined}
          actions={
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  aria-label="Search suppliers"
                  placeholder="Search name, code or contact"
                  value={q}
                  onChange={(e) => setParam('q', e.target.value)}
                  className="h-8 w-56 pl-8 text-sm"
                />
              </div>
              <Select value={status} onValueChange={(v) => setParam('status', v)}>
                <SelectTrigger className="h-8 w-36 text-sm" aria-label="Filter by status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="suspended">On hold</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                </SelectContent>
              </Select>
            </div>
          }
        >
          {suppliers.isError ? (
            <ErrorState title="We couldn't load suppliers." onRetry={() => suppliers.refetch()} />
          ) : suppliers.isLoading ? (
            <RowsSkeleton rows={4} />
          ) : rows.length === 0 ? (
            filtered ? (
              <EmptyState
                icon={Search}
                title="No suppliers match your filters"
                action={{ label: 'Clear filters', onClick: () => setParams({}, { replace: true }) }}
              />
            ) : (
              <EmptyState
                icon={Truck}
                title="No suppliers yet"
                description="Add the suppliers your branches order from so purchase orders and contracts can be tracked."
                action={hasSupplierWrite ? { label: 'Add supplier', href: '/suppliers/create' } : undefined}
              />
            )
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="hidden lg:table-cell">Contact</TableHead>
                  <TableHead className="hidden lg:table-cell">Payment terms</TableHead>
                  <TableHead className="text-right">Lead time</TableHead>
                  <TableHead className="text-right">On-time</TableHead>
                  <TableHead className="text-right">Rating</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((s) => {
                  const p = perfBy.get(s.id);
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <Link to={`/suppliers/${s.id}`} className="font-medium hover:underline">
                          {s.name}
                        </Link>
                        {s.code && <div className="whitespace-nowrap font-mono text-2xs text-muted-foreground">{s.code}</div>}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{supplierTypeLabel(s.supplier_type)}</TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <div>{s.contact_name ?? '—'}</div>
                        <div className="text-xs text-muted-foreground">{s.contact_email ?? ''}</div>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">{s.payment_terms ?? '—'}</TableCell>
                      <TableCell className="num whitespace-nowrap text-right">{plural(s.lead_time_days, 'day')}</TableCell>
                      <TableCell className="num text-right">{pct(p?.on_time_delivery_rate)}</TableCell>
                      <TableCell className="num whitespace-nowrap text-right">{rating(p?.overall_rating)}</TableCell>
                      <TableCell>
                        <StatusBadge status={s.status} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Panel>
      </PageBody>
    </>
  );
};

export default SuppliersListPage;
