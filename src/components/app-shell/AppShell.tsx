import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronsUpDown, LogOut, Search } from 'lucide-react';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import { useAuth, signOut } from '@/hooks/useAuth';
import {
  ACCOUNT_NAV,
  audienceForRole,
  isItemActive,
  navForAudience,
  resolveTrail,
  type NavBadgeKey,
} from './nav-config';

/**
 * Pages written before the shell rendered their own marketing navbar / sidebar.
 * They read this flag and render nothing when they are inside the shell.
 */
const AppShellContext = createContext(false);
export const useInAppShell = () => useContext(AppShellContext);

const initials = (name?: string | null, email?: string | null) => {
  const src = (name || email || '?').trim();
  const parts = src.split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
};

const roleLabel = (role: string | null) =>
  ({ franchisor: 'Head office', admin: 'Administrator', franchisee: 'Franchisee' } as Record<string, string>)[
    role ?? ''
  ] ?? 'Member';

function useNavBadges(userId: string | undefined, headOffice: boolean) {
  const { data } = useQuery({
    queryKey: ['shell-badges', userId, headOffice],
    enabled: !!userId,
    refetchInterval: 60_000,
    staleTime: 30_000,
    queryFn: async () => {
      const unreadQ = supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', userId!)
        .eq('is_read', false);
      const pendingQ = headOffice
        ? supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'pending_approval')
        : null;
      const cartQ = !headOffice
        ? supabase.from('shopping_cart').select('quantity').eq('user_id', userId!)
        : null;
      const [unread, pending, cart] = await Promise.all([unreadQ, pendingQ, cartQ]);
      return {
        unread: unread.count ?? 0,
        pendingApprovals: pending?.count ?? 0,
        cartItems: (cart?.data ?? []).reduce((n: number, r: { quantity: number }) => n + (r.quantity ?? 0), 0),
      } as Record<NavBadgeKey, number>;
    },
  });
  return data ?? { unread: 0, pendingApprovals: 0, cartItems: 0 };
}

const AppSidebar: React.FC<{ badges: Record<NavBadgeKey, number> }> = ({ badges }) => {
  const { pathname } = useLocation();
  const { role, user } = useAuth();
  const audience = audienceForRole(role);
  const groups = navForAudience(audience);

  return (
    <Sidebar collapsible="icon" className="border-r-0">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-3">
        <Link
          to={audience === 'head_office' ? '/franchisor-dashboard' : '/franchisee-dashboard'}
          className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-white text-[13px] font-bold text-sidebar-background">
            F
          </span>
          <span className="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm font-semibold text-white" translate="no">FranchiseHub</span>
            <span className="truncate text-2xs text-sidebar-muted">
              {audience === 'head_office' ? 'Head office console' : 'Branch workspace'}
            </span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="gap-0 py-2">
        {groups.map((group, gi) => (
          <SidebarGroup key={group.label ?? gi} className="py-1">
            {group.label && (
              <SidebarGroupLabel className="h-7 text-2xs font-medium text-sidebar-muted">{group.label}</SidebarGroupLabel>
            )}
            <SidebarMenu>
              {group.items.map((item) => {
                const active = isItemActive(item, pathname);
                const count = item.badge ? badges[item.badge] : 0;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.title}
                      className="h-8 text-[13px] text-sidebar-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-white data-[active=true]:shadow-[inset_2px_0_0_hsl(var(--sidebar-ring))]"
                    >
                      <Link to={item.href} aria-current={active ? 'page' : undefined}>
                        <item.icon aria-hidden="true" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                    {count > 0 && (
                      <SidebarMenuBadge
                        className="rounded bg-sidebar-ring/20 text-white peer-data-[active=true]/menu-button:text-white"
                        aria-label={`${count} pending`}
                      >
                        {count > 99 ? '99+' : count}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-2">
        <UserMenu name={user?.full_name} email={user?.email} role={role} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
};

const UserMenu: React.FC<{ name?: string | null; email?: string | null; role: string | null }> = ({
  name,
  email,
  role,
}) => {
  const navigate = useNavigate();
  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      navigate('/login', { replace: true });
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          size="lg"
          className="h-11 text-sidebar-foreground data-[state=open]:bg-sidebar-accent"
          aria-label="Account menu"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sidebar-accent text-2xs font-semibold text-white">
            {initials(name, email)}
          </span>
          <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
            <span className="truncate text-[13px] font-medium text-white">{name || email}</span>
            <span className="truncate text-2xs text-sidebar-muted">{roleLabel(role)}</span>
          </span>
          <ChevronsUpDown className="ml-auto size-4 opacity-60" aria-hidden="true" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm font-medium">{name || 'Signed in'}</div>
          <div className="truncate text-xs text-muted-foreground" style={{ overflowWrap: 'anywhere' }}>
            {email}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {ACCOUNT_NAV.map((i) => (
            <DropdownMenuItem key={i.href} asChild>
              <Link to={i.href}>
                <i.icon className="mr-2 size-4 text-muted-foreground" aria-hidden="true" />
                {i.title}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleSignOut}>
          <LogOut className="mr-2 size-4 text-muted-foreground" aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** ⌘K page switcher — power users jump anywhere without the sidebar. */
const CommandMenu: React.FC<{ open: boolean; onOpenChange: (o: boolean) => void }> = ({ open, onOpenChange }) => {
  const navigate = useNavigate();
  const { role } = useAuth();
  const groups = navForAudience(audienceForRole(role));
  const go = (href: string) => {
    onOpenChange(false);
    navigate(href);
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Go to a page…" />
      <CommandList>
        <CommandEmpty>No pages match that search.</CommandEmpty>
        {groups.map((g, gi) => (
          <CommandGroup key={g.label ?? gi} heading={g.label ?? 'General'}>
            {g.items.map((i) => (
              <CommandItem key={i.href} value={`${i.title} ${(i.keywords ?? []).join(' ')}`} onSelect={() => go(i.href)}>
                <i.icon className="mr-2 size-4 text-muted-foreground" aria-hidden="true" />
                {i.title}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        <CommandGroup heading="Account">
          {ACCOUNT_NAV.map((i) => (
            <CommandItem key={i.href} value={`account ${i.title}`} onSelect={() => go(i.href)}>
              <i.icon className="mr-2 size-4 text-muted-foreground" aria-hidden="true" />
              {i.title}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
};

const TopBar: React.FC<{ unread: number; onSearch: () => void }> = ({ unread, onSearch }) => {
  const { pathname } = useLocation();
  const { role } = useAuth();
  const trail = useMemo(() => resolveTrail(audienceForRole(role), pathname), [role, pathname]);
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-card/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:px-4">
      <SidebarTrigger className="-ml-1 text-muted-foreground" aria-label="Toggle navigation" />
      <Separator orientation="vertical" className="mx-1 h-5" />
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1.5 text-sm">
          {trail?.group && (
            <>
              <li className="hidden truncate text-muted-foreground sm:block">{trail.group}</li>
              <li aria-hidden="true" className="hidden text-border-strong sm:block">/</li>
            </>
          )}
          <li className="truncate font-medium text-foreground" aria-current="page">
            {trail?.item.title ?? 'Workspace'}
          </li>
        </ol>
      </nav>

      <Button
        variant="outline"
        size="sm"
        onClick={onSearch}
        className="hidden w-56 justify-start gap-2 text-muted-foreground shadow-none md:inline-flex"
      >
        <Search aria-hidden="true" />
        <span className="flex-1 text-left">Search pages…</span>
        <kbd className="pointer-events-none rounded border bg-muted px-1.5 font-mono text-2xs">{isMac ? '⌘' : 'Ctrl'} K</kbd>
      </Button>
      <Button variant="ghost" size="icon" className="md:hidden" onClick={onSearch} aria-label="Search pages">
        <Search />
      </Button>

      <Button variant="ghost" size="icon" asChild className="relative text-muted-foreground">
        <Link to="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Bell />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-white num">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>
      </Button>
    </header>
  );
};

const PageSkeleton = () => (
  <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading page">
    <div className="h-7 w-56 animate-pulse rounded bg-muted" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-lg border bg-card" />
      ))}
    </div>
    <div className="h-80 animate-pulse rounded-lg border bg-card" />
  </div>
);

const AppShell: React.FC = () => {
  const { user, role } = useAuth();
  const [cmdOpen, setCmdOpen] = useState(false);
  const badges = useNavBadges(user?.id, audienceForRole(role) === 'head_office');
  const { pathname } = useLocation();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Route change: move focus to main for screen-reader + keyboard users, reset scroll.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <AppShellContext.Provider value={true}>
      <SidebarProvider>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow-md"
        >
          Skip to content
        </a>
        <AppSidebar badges={badges} />
        <SidebarInset className="min-w-0 bg-background">
          <TopBar unread={badges.unread} onSearch={() => setCmdOpen(true)} />
          <main id="main-content" tabIndex={-1} className="app-main min-w-0 flex-1 outline-none">
            <React.Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </React.Suspense>
          </main>
        </SidebarInset>
        <CommandMenu open={cmdOpen} onOpenChange={setCmdOpen} />
      </SidebarProvider>
    </AppShellContext.Provider>
  );
};

export default AppShell;

/** Standard page scaffolding so every screen has the same rhythm. */
export const PageHeader: React.FC<{
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}> = ({ title, description, actions, meta }) => (
  <div className="flex flex-col gap-3 border-b bg-card px-4 py-5 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-8">
    <div className="min-w-0">
      <h1 className="text-xl font-semibold leading-tight sm:text-[22px]">{title}</h1>
      {description && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>}
      {meta && <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">{meta}</div>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const PageBody: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <div className={`mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 ${className ?? ''}`}>{children}</div>
);

