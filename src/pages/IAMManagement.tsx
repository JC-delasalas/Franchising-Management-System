import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Info, Search, ShieldCheck, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { RequireAuth } from '@/components/auth/AuthGuard';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Kpi, Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { date, dateTime, integer, plural, relative } from '@/lib/format';

/**
 * Users & access (head office).
 *
 * Read-only directory of real accounts (user_profiles) and the branches each
 * person is linked to. Role and status changes are permission changes and must be
 * audited (CLAUDE.md) — they are not editable from this screen yet; a Super Admin
 * makes them. The previous version showed locally-stored demo users, which was misleading.
 */

interface ProfileRow {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  status: string;
  last_login_at: string | null;
  created_at: string;
}
interface LocRow {
  id: string;
  name: string;
  franchisee_id: string | null;
  manager_id: string | null;
}

type RoleFilter = 'all' | 'head_office' | 'franchisee' | 'other';

const ROLE_LABEL: Record<string, string> = {
  franchisor: 'Head office admin',
  admin: 'Super admin',
  franchisee: 'Franchisee owner',
  staff: 'Branch staff',
  user: 'Applicant',
};

const ROLE_GUIDE: { role: string; scope: string }[] = [
  { role: 'Super admin', scope: 'System configuration and user access. Rarely used day to day.' },
  { role: 'Head office admin', scope: 'Runs franchisor operations across all branches: approvals, suppliers, billing review.' },
  { role: 'Franchisee owner', scope: 'Owns one or more branches. Sees only their own branches, sales and billing.' },
  { role: 'Branch staff', scope: 'Day-to-day branch work for assigned branches only.' },
  { role: 'Applicant', scope: 'Has applied for a franchise. No access to branch or network data.' },
];

const group = (role: string): RoleFilter =>
  role === 'franchisor' || role === 'admin' ? 'head_office' : role === 'franchisee' || role === 'staff' ? 'franchisee' : 'other';

const IAMContent: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const roleFilter = (['all', 'head_office', 'franchisee', 'other'].includes(params.get('role') ?? '') ? params.get('role') : 'all') as RoleFilter;
  const q = params.get('q') ?? '';

  const { data, isLoading, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['iam-directory'],
    staleTime: 60_000,
    queryFn: async () => {
      const [profiles, locations] = await Promise.all([
        supabase.from('user_profiles').select('id, email, full_name, role, status, last_login_at, created_at').order('full_name'),
        supabase.from('franchise_locations').select('id, name, franchisee_id, manager_id').order('name'),
      ]);
      if (profiles.error) throw profiles.error;
      if (locations.error) throw locations.error;
      return { profiles: (profiles.data ?? []) as ProfileRow[], locations: (locations.data ?? []) as LocRow[] };
    },
  });

  const branchesByUser = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const l of data?.locations ?? []) {
      for (const uid of [l.franchisee_id, l.manager_id]) {
        if (!uid) continue;
        const arr = m.get(uid) ?? [];
        if (!arr.includes(l.name)) arr.push(l.name);
        m.set(uid, arr);
      }
    }
    return m;
  }, [data?.locations]);

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (!v || v === 'all') next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: true });
  };

  const all = data?.profiles ?? [];
  const rows = all.filter((p) => {
    const n = q.trim().toLowerCase();
    return (
      (roleFilter === 'all' || group(p.role) === roleFilter) &&
      (!n || (p.full_name ?? '').toLowerCase().includes(n) || (p.email ?? '').toLowerCase().includes(n))
    );
  });
  const filtered = roleFilter !== 'all' || !!q;

  return (
    <>
      <PageHeader
        title="Users & access"
        description="Everyone with an account, their role and the branches they can see."
        meta={dataUpdatedAt ? <span>Updated {dateTime(new Date(dataUpdatedAt))}</span> : undefined}
      />
      <PageBody>
        {isError ? (
          <div className="rounded-lg border bg-card">
            <ErrorState title="We couldn't load users." onRetry={() => refetch()} />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi label="Active accounts" period="Current" loading={isLoading} value={integer(all.filter((p) => p.status === 'active').length)} hint={`of ${plural(all.length, 'account')}`} />
              <Kpi label="Head office" period="Current" loading={isLoading} value={integer(all.filter((p) => group(p.role) === 'head_office').length)} />
              <Kpi label="Franchisees and branch staff" period="Current" loading={isLoading} value={integer(all.filter((p) => group(p.role) === 'franchisee').length)} />
              <Kpi
                label="Signed in"
                period="Last 30 days"
                loading={isLoading}
                value={integer(all.filter((p) => p.last_login_at && Date.now() - new Date(p.last_login_at).getTime() < 30 * 86_400_000).length)}
              />
            </div>

            <Panel
              title="People"
              description={data ? `${plural(rows.length, 'account')}${filtered ? ' match your filters' : ''}` : undefined}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input aria-label="Search people" placeholder="Search name or email" value={q} onChange={(e) => setParam('q', e.target.value)} className="h-8 w-52 pl-8 text-sm" />
                  </div>
                  <Segmented
                    label="Filter by role"
                    value={roleFilter}
                    onChange={(v) => setParam('role', v)}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'head_office', label: 'Head office' },
                      { value: 'franchisee', label: 'Branches' },
                      { value: 'other', label: 'Other' },
                    ]}
                  />
                </div>
              }
              footer={
                <span className="inline-flex items-start gap-1.5">
                  <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                  Role and status changes affect what people can see, so they are made by a Super Admin outside this screen for now.
                </span>
              }
            >
              {isLoading ? (
                <RowsSkeleton rows={6} />
              ) : rows.length === 0 ? (
                filtered ? (
                  <EmptyState icon={Search} title="No people match your filters" action={{ label: 'Clear filters', onClick: () => setParams({}, { replace: true }) }} />
                ) : (
                  <EmptyState icon={Users} title="No accounts yet" />
                )
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Branch access</TableHead>
                      <TableHead>Last sign-in</TableHead>
                      <TableHead className="hidden lg:table-cell">Joined</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((p) => {
                      const branches = branchesByUser.get(p.id) ?? [];
                      return (
                        <TableRow key={p.id}>
                          <TableCell>
                            <div className="font-medium">{p.full_name || '—'}</div>
                            <div className="text-xs text-muted-foreground">{p.email ?? '—'}</div>
                          </TableCell>
                          <TableCell>{ROLE_LABEL[p.role] ?? p.role}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {group(p.role) === 'head_office' ? 'All branches' : branches.length ? branches.join(', ') : '—'}
                          </TableCell>
                          <TableCell className="num whitespace-nowrap text-muted-foreground" title={p.last_login_at ? dateTime(p.last_login_at) : undefined}>
                            {p.last_login_at ? relative(p.last_login_at) : 'Never'}
                          </TableCell>
                          <TableCell className="num hidden whitespace-nowrap text-muted-foreground lg:table-cell">{date(p.created_at)}</TableCell>
                          <TableCell>
                            <StatusBadge status={p.status} />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Panel>

            <Panel title="Roles" description="What each role can see and do">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-56">Role</TableHead>
                    <TableHead>Access</TableHead>
                    <TableHead className="text-right">People</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ROLE_GUIDE.map((r) => {
                    const key = Object.entries(ROLE_LABEL).find(([, v]) => v === r.role)?.[0];
                    return (
                      <TableRow key={r.role}>
                        <TableCell className="font-medium">{r.role}</TableCell>
                        <TableCell className="text-muted-foreground">{r.scope}</TableCell>
                        <TableCell className="num text-right">{isLoading ? '—' : integer(all.filter((p) => p.role === key).length)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Panel>
          </>
        )}
      </PageBody>
    </>
  );
};

const IAMManagement: React.FC = () => {
  const { canAccessIAM } = useAuthorization();

  if (!canAccessIAM) {
    return (
      <>
        <PageHeader title="Users & access" />
        <PageBody>
          <div className="rounded-lg border bg-card">
            <EmptyState
              icon={ShieldCheck}
              title="You don't have access to user management"
              description="Ask a Super Admin or head office admin to grant access if you need it."
              action={{ label: 'Go to dashboard', href: '/dashboard' }}
            />
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <RequireAuth role="franchisor">
      <IAMContent />
    </RequireAuth>
  );
};

export default IAMManagement;
