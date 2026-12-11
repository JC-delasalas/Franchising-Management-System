import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Megaphone, Search } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { FileTable, useMyBranches, useSharedFiles } from '@/components/franchisee-resources/resources';
import { plural } from '@/lib/format';

/**
 * Marketing materials shared by head office (file_storage: marketing + brand).
 * Branches use these as issued — brand assets are not edited at branch level
 * (CLAUDE.md rule 1). Changes go through head office as a request.
 */
const CATEGORIES = ['marketing', 'brand'];
type Kind = 'all' | 'marketing' | 'brand';

const MarketingAssets = () => {
  const [params, setParams] = useSearchParams();
  const kind = (['all', 'marketing', 'brand'].includes(params.get('kind') ?? '') ? params.get('kind') : 'all') as Kind;
  const q = params.get('q') ?? '';

  const branches = useMyBranches();
  const brandIds = useMemo(
    () => (branches.data ? Array.from(new Set(branches.data.map((b) => b.franchise?.id).filter(Boolean) as string[])) : undefined),
    [branches.data]
  );
  const files = useSharedFiles(CATEGORIES, brandIds);

  const setParam = (k: string, v: string, def: string) => {
    const next = new URLSearchParams(params);
    if (v === def) next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: true });
  };

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (files.data ?? []).filter(
      (f) =>
        (kind === 'all' || f.category === kind) &&
        (!term || [f.original_filename, f.filename, f.description, f.franchise?.name].some((s) => s?.toLowerCase().includes(term)))
    );
  }, [files.data, kind, q]);

  const loading = branches.isLoading || files.isLoading;
  const error = branches.isError || files.isError;

  return (
    <>
      <PageHeader
        title="Marketing materials"
        description="Menus, posters and brand guidelines issued by head office for your branches."
      />
      <PageBody>
        <Panel
          title="Shared files"
          description={loading ? 'Loading…' : plural(files.data?.length ?? 0, 'file') + ' for your brands'}
          actions={
            <div className="flex items-center gap-2">
              <div className="relative hidden sm:block">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={q}
                  onChange={(e) => setParam('q', e.target.value, '')}
                  placeholder="Search files"
                  aria-label="Search files"
                  className="h-8 w-56 pl-8 text-sm"
                />
              </div>
              <Segmented
                label="File type"
                value={kind}
                onChange={(v) => setParam('kind', v, 'all')}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'marketing', label: 'Promotional' },
                  { value: 'brand', label: 'Brand' },
                ]}
              />
            </div>
          }
          footer="Use materials as issued. For a different size, language or a local promo, request it from head office so it stays on-brand."
        >
          {error ? (
            <ErrorState onRetry={() => { branches.refetch(); files.refetch(); }} />
          ) : loading ? (
            <RowsSkeleton rows={4} />
          ) : (files.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No marketing materials yet"
              description="When head office shares menus, posters or brand files for your brands, they will be listed here."
              action={{ label: 'Ask head office', href: '/franchisee/support-requests?topic=marketing' }}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              compact
              title="No files match"
              description="Try a different search or file type."
              action={{ label: 'Clear filters', onClick: () => setParams(new URLSearchParams(), { replace: true }) }}
            />
          ) : (
            <FileTable files={rows} />
          )}
        </Panel>
        {!loading && !error && (files.data?.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 shadow-xs">
            <p className="text-sm text-muted-foreground">Need a material that isn't here, such as signage for a new branch?</p>
            <Button asChild size="sm" variant="outline">
              <Link to="/franchisee/support-requests?topic=marketing">Request material</Link>
            </Button>
          </div>
        )}
      </PageBody>
    </>
  );
};

export default MarketingAssets;
