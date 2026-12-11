import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Package, Search } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { integer, peso, plural } from '@/lib/format';
import { useSupplierProducts, useSuppliers } from '@/components/suppliers/supplier-data';

const SupplierProductsPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const products = useSupplierProducts();
  const suppliers = useSuppliers();
  const supplierById = useMemo(() => new Map((suppliers.data ?? []).map((s) => [s.id, s])), [suppliers.data]);

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (products.data ?? [])
      .filter(
        (p) =>
          !n ||
          (p.product?.name ?? '').toLowerCase().includes(n) ||
          (p.supplier_sku ?? '').toLowerCase().includes(n) ||
          (supplierById.get(p.supplier_id)?.name ?? '').toLowerCase().includes(n)
      )
      .sort((a, b) => (a.product?.name ?? '').localeCompare(b.product?.name ?? ''));
  }, [products.data, q, supplierById]);

  return (
    <>
      <PageHeader title="Supplier products" description="Which supplier provides each product, at what cost and lead time. Branch prices are set separately in the product catalog." />
      <PageBody>
        <Panel
          title="Product sourcing"
          description={products.data ? plural(rows.length, 'supplier product') : undefined}
          actions={
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                aria-label="Search products"
                placeholder="Search product, SKU or supplier"
                value={q}
                onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
                className="h-8 w-64 pl-8 text-sm"
              />
            </div>
          }
        >
          {products.isError ? (
            <ErrorState title="We couldn't load supplier products." onRetry={() => products.refetch()} />
          ) : products.isLoading ? (
            <RowsSkeleton rows={8} />
          ) : rows.length === 0 ? (
            q ? (
              <EmptyState icon={Search} title="No products match your search" action={{ label: 'Clear search', onClick: () => setParams({}, { replace: true }) }} />
            ) : (
              <EmptyState icon={Package} title="No products linked to suppliers yet" description="Link catalog products to a supplier to track unit cost and lead time." />
            )
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Supplier SKU</TableHead>
                  <TableHead className="text-right">Unit cost (₱)</TableHead>
                  <TableHead className="text-right">Min. order</TableHead>
                  <TableHead className="text-right">Lead time</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Priority</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => {
                  const s = supplierById.get(p.supplier_id);
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="font-medium">{p.product?.name ?? '—'}</div>
                        {p.product?.category && <div className="text-xs text-muted-foreground">{p.product.category}</div>}
                      </TableCell>
                      <TableCell>
                        {s ? (
                          <Link to={`/suppliers/${s.id}`} className="hover:underline">
                            {s.name}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">{p.supplier_sku ?? '—'}</TableCell>
                      <TableCell className="num text-right">{p.unit_cost === null ? '—' : peso(p.unit_cost)}</TableCell>
                      <TableCell className="num whitespace-nowrap text-right">
                        {integer(p.minimum_order_quantity)} {p.product?.unit_of_measure ?? ''}
                      </TableCell>
                      <TableCell className="num whitespace-nowrap text-right">{p.lead_time_days === null ? '—' : plural(p.lead_time_days, 'day')}</TableCell>
                      <TableCell className="num hidden text-right lg:table-cell">{p.priority_rank === 1 ? 'Primary' : `Backup ${p.priority_rank - 1}`}</TableCell>
                      <TableCell>
                        <StatusBadge status={p.active ? 'active' : 'inactive'} />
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

export default SupplierProductsPage;
