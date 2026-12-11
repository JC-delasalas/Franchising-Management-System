import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Store } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FileTable, useMyBranches, useSharedFiles, type BranchRow } from '@/components/franchisee-resources/resources';
import { date, pesoWhole } from '@/lib/format';

/**
 * Franchise terms per branch, as configured for each brand in FranchiseHub.
 * Business rule: the signed franchise agreement governs. Rates shown here are the
 * brand's configured rates used for fee ESTIMATES — this page never states final
 * liability or contract status (CLAUDE.md rule 2).
 */

const rate = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Number(v).toLocaleString('en-PH', { maximumFractionDigits: 2 })}%`);

const Term: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="num text-right font-medium">{children}</dd>
  </div>
);

const BrandTerms: React.FC<{ brand: NonNullable<BranchRow['franchise']>; branches: BranchRow[] }> = ({ brand, branches }) => (
  <Panel
    title={brand.name}
    description={`${branches.length === 1 ? '1 branch' : `${branches.length} branches`} under this brand`}
    footer={brand.contact_email ? <>Brand contact: <a className="text-foreground hover:underline" href={`mailto:${brand.contact_email}`}>{brand.contact_email}</a></> : undefined}
  >
    <dl className="divide-y">
      <Term label="Royalty rate">{rate(brand.royalty_rate)} of approved sales</Term>
      <Term label="Marketing fee rate">{rate(brand.marketing_fee_rate)} of approved sales</Term>
      <Term label="Franchise fee">{brand.franchise_fee ? pesoWhole(brand.franchise_fee) : '—'}</Term>
      <Term label="Territory">{brand.territory || '—'}</Term>
    </dl>
    {brand.support_provided && brand.support_provided.length > 0 && (
      <div className="border-t px-4 py-3">
        <p className="text-xs font-medium text-muted-foreground">Support included</p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {brand.support_provided.map((s) => (
            <li key={s} className="rounded-md border bg-muted/50 px-2 py-0.5 text-xs">
              {s}
            </li>
          ))}
        </ul>
      </div>
    )}
  </Panel>
);

const ContractPackage = () => {
  const branches = useMyBranches();
  const brands = useMemo(() => {
    const m = new Map<string, { brand: NonNullable<BranchRow['franchise']>; branches: BranchRow[] }>();
    for (const b of branches.data ?? []) {
      if (!b.franchise) continue;
      const e = m.get(b.franchise.id) ?? { brand: b.franchise, branches: [] };
      e.branches.push(b);
      m.set(b.franchise.id, e);
    }
    return Array.from(m.values());
  }, [branches.data]);
  const brandIds = branches.data ? brands.map((b) => b.brand.id) : undefined;
  const docs = useSharedFiles(['operations', 'contract', 'brand'], brandIds);

  return (
    <>
      <PageHeader
        title="Contract and package"
        description="Your branches and the franchise terms configured for each brand."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/franchisee/support-requests?topic=contract">Ask about my contract</Link>
          </Button>
        }
      />
      <PageBody>
        <Panel title="Your branches" description="Branches linked to your account">
          {branches.isError ? (
            <ErrorState onRetry={() => branches.refetch()} />
          ) : branches.isLoading ? (
            <RowsSkeleton rows={2} />
          ) : (branches.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon={Store}
              title="No branches linked yet"
              description="Head office links branches to your account once your franchise agreement is in place."
              action={{ label: 'Contact head office', href: '/franchisee/support-requests?topic=contract' }}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Branch</TableHead>
                  <TableHead className="hidden sm:table-cell">Code</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead className="hidden md:table-cell">City</TableHead>
                  <TableHead className="hidden md:table-cell">Opened</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {branches.data!.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-medium">{b.name}</TableCell>
                    <TableCell className="hidden whitespace-nowrap font-mono text-xs sm:table-cell">{b.location_code ?? '—'}</TableCell>
                    <TableCell>{b.franchise?.name ?? '—'}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{b.city ?? '—'}</TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{b.opening_date ? date(b.opening_date) : '—'}</TableCell>
                    <TableCell>
                      <StatusBadge status={b.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>

        {brands.length > 0 && (
          <section aria-labelledby="terms-heading" className="space-y-3">
            <div>
              <h2 id="terms-heading" className="text-sm font-semibold">Franchise terms by brand</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Rates used for your fee estimates. Your signed franchise agreement governs if anything here differs — tell head office so it can be corrected.
              </p>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              {brands.map((b) => (
                <BrandTerms key={b.brand.id} brand={b.brand} branches={b.branches} />
              ))}
            </div>
          </section>
        )}

        <Panel
          title="Agreement and operations documents"
          description="Manuals and guidelines that form part of your franchise package"
          footer="Signed agreement copies are kept by head office. Request a certified copy any time."
        >
          {docs.isError ? (
            <ErrorState onRetry={() => docs.refetch()} />
          ) : docs.isLoading || branches.isLoading ? (
            <RowsSkeleton rows={2} />
          ) : (docs.data?.length ?? 0) === 0 ? (
            <EmptyState
              compact
              icon={FileText}
              title="No documents shared yet"
              description="Head office has not shared agreement or operations documents for your brands."
            />
          ) : (
            <FileTable files={docs.data!} />
          )}
        </Panel>
      </PageBody>
    </>
  );
};

export default ContractPackage;
