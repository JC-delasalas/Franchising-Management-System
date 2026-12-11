import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FileSignature } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, integer, manilaISODate, plural } from '@/lib/format';
import { contractStatus, daysUntil, isContractInForce, RENEWAL_WINDOW, useContracts, useSuppliers } from '@/components/suppliers/supplier-data';

const SupplierContractsPage: React.FC = () => {
  const contracts = useContracts();
  const suppliers = useSuppliers();
  const supplierById = useMemo(() => new Map((suppliers.data ?? []).map((s) => [s.id, s])), [suppliers.data]);
  const today = manilaISODate();

  const rows = contracts.data ?? [];
  const active = rows.filter((c) => isContractInForce(c, today));
  const endingSoon = active.filter((c) => {
    const d = daysUntil(c.end_date, today);
    return d !== null && d <= RENEWAL_WINDOW;
  });

  return (
    <>
      <PageHeader title="Supplier contracts" description="Supply agreements on file and when they are due for renewal review." />
      <PageBody>
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi label="Active contracts" period="As of today" loading={contracts.isLoading} value={integer(active.length)} />
          <Kpi label="Due for renewal review" period={`Ending within ${RENEWAL_WINDOW} days`} loading={contracts.isLoading} value={integer(endingSoon.length)} />
          <Kpi label="Contracts on file" period="All time" loading={contracts.isLoading} value={integer(rows.length)} />
        </div>

        <Panel title="All contracts" description="Soonest ending first" footer="Renewal dates are reminders for review. Nothing is renewed or ended automatically.">
          {contracts.isError ? (
            <ErrorState title="We couldn't load contracts." onRetry={() => contracts.refetch()} />
          ) : contracts.isLoading ? (
            <RowsSkeleton rows={4} />
          ) : rows.length === 0 ? (
            <EmptyState icon={FileSignature} title="No supplier contracts on file" description="Contracts you record against a supplier will appear here with their renewal dates." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Contract no.</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead className="hidden lg:table-cell">Terms</TableHead>
                  <TableHead>Start</TableHead>
                  <TableHead>End</TableHead>
                  <TableHead className="text-right">Days left</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => {
                  const s = supplierById.get(c.supplier_id);
                  const left = daysUntil(c.end_date, today);
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs">{c.contract_number ?? '—'}</TableCell>
                      <TableCell>
                        {s ? (
                          <Link to={`/suppliers/${s.id}`} className="font-medium hover:underline">
                            {s.name}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="hidden max-w-xs text-muted-foreground lg:table-cell">{c.terms ?? '—'}</TableCell>
                      <TableCell className="num whitespace-nowrap">{date(c.start_date)}</TableCell>
                      <TableCell className="num whitespace-nowrap">{date(c.end_date)}</TableCell>
                      <TableCell className="num whitespace-nowrap text-right">{left === null ? '—' : left < 0 ? 'Ended' : plural(left, 'day')}</TableCell>
                      <TableCell>
                        <StatusBadge {...contractStatus(c, today)} />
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

export default SupplierContractsPage;
