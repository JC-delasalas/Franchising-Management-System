import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Megaphone,
  Package,
  PackageCheck,
  Search,
  Settings,
  ShoppingCart,
  Trash2,
  Truck,
  Undo2,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { NotificationsAPI } from '@/api/notifications';
import { cn } from '@/lib/utils';
import { dateTime, integer, peso, plural, relative } from '@/lib/format';

/** Notification type → label + icon. "Returned", not "Rejected", toward franchisees. */
const TYPES: Record<string, { label: string; icon: LucideIcon }> = {
  order_created: { label: 'Order placed', icon: ShoppingCart },
  order_approved: { label: 'Order approved', icon: CheckCircle2 },
  order_rejected: { label: 'Order returned', icon: Undo2 },
  order_shipped: { label: 'Order shipped', icon: Truck },
  order_delivered: { label: 'Order delivered', icon: PackageCheck },
  low_stock_alert: { label: 'Low stock', icon: AlertTriangle },
  payment_reminder: { label: 'Payment reminder', icon: Wallet },
  system_announcement: { label: 'Announcement', icon: Megaphone },
};
const typeMeta = (t: string) => TYPES[t] ?? { label: 'Update', icon: Bell };

type Status = 'all' | 'unread';

const NotificationsPage: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') === 'unread' ? 'unread' : 'all') as Status;
  const type = params.get('type') ?? 'all';
  const q = params.get('q') ?? '';
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);

  const setParam = (k: string, v: string, def: string) => {
    const next = new URLSearchParams(params);
    if (v === def) next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: true });
    setSelected([]);
  };

  const { data: notifications = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications-full'],
    queryFn: () => NotificationsAPI.getNotifications(100, 0),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications-full'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
  };

  const markAsRead = useMutation({ mutationFn: NotificationsAPI.markAsRead, onSuccess: invalidate });
  const markAllAsRead = useMutation({
    mutationFn: NotificationsAPI.markAllAsRead,
    onSuccess: () => {
      invalidate();
      toast({ title: 'All notifications marked as read' });
    },
  });
  const remove = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await NotificationsAPI.deleteNotification(id);
      return ids.length;
    },
    onSuccess: (n) => {
      invalidate();
      setSelected([]);
      toast({ title: `${plural(n, 'notification')} deleted` });
    },
    onError: () => toast({ title: 'Some notifications could not be deleted', description: 'Try again.', variant: 'destructive' }),
  });

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return notifications.filter(
      (n) =>
        (status === 'all' || !n.is_read) &&
        (type === 'all' || n.type === type) &&
        (!term || n.title.toLowerCase().includes(term) || n.message.toLowerCase().includes(term))
    );
  }, [notifications, q, status, type]);

  const presentTypes = useMemo(() => Array.from(new Set(notifications.map((n) => n.type))), [notifications]);
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const allSelected = filtered.length > 0 && selected.length === filtered.length;

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const markSelectedRead = () => {
    selected.forEach((id) => {
      const n = notifications.find((x) => x.id === id);
      if (n && !n.is_read) markAsRead.mutate(id);
    });
    setSelected([]);
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Order updates, stock alerts and announcements from head office."
        meta={!isLoading && !isError ? <span>{unreadCount === 0 ? 'All caught up' : `${integer(unreadCount)} unread`}</span> : undefined}
        actions={
          <>
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={() => markAllAsRead.mutate()} disabled={markAllAsRead.isPending}>
                <CheckCheck aria-hidden="true" />
                {markAllAsRead.isPending ? 'Marking…' : 'Mark all as read'}
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link to="/notification-settings">
                <Settings aria-hidden="true" />
                Settings
              </Link>
            </Button>
          </>
        }
      />
      <PageBody>
        <div className="max-w-[1080px] space-y-6">
        <Panel
          title={status === 'unread' ? 'Unread' : 'All notifications'}
          description={isLoading ? 'Loading…' : `${plural(filtered.length, 'notification')}${filtered.length !== notifications.length ? ` of ${integer(notifications.length)}` : ''}`}
          actions={
            <Segmented
              label="Show"
              value={status}
              onChange={(v) => setParam('status', v, 'all')}
              options={[
                { value: 'all', label: 'All' },
                { value: 'unread', label: 'Unread' },
              ]}
            />
          }
        >
          <div className="flex flex-col gap-2 border-b px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <Checkbox
                checked={allSelected}
                onCheckedChange={() => setSelected(allSelected ? [] : filtered.map((n) => n.id))}
                aria-label="Select all shown notifications"
                disabled={filtered.length === 0}
              />
              {selected.length > 0 ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">{integer(selected.length)} selected</span>
                  <Button size="sm" variant="outline" onClick={markSelectedRead}>
                    Mark as read
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirmDelete(selected)}>
                    Delete…
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="flex flex-1 items-center gap-2 sm:justify-end">
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={q}
                  onChange={(e) => setParam('q', e.target.value, '')}
                  placeholder="Search notifications"
                  aria-label="Search notifications"
                  className="h-8 pl-8 text-sm"
                />
              </div>
              <Select value={type} onValueChange={(v) => setParam('type', v, 'all')}>
                <SelectTrigger className="h-8 w-44 text-sm" aria-label="Filter by type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {presentTypes.map((t) => (
                    <SelectItem key={t} value={t}>
                      {typeMeta(t).label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : isLoading ? (
            <RowsSkeleton rows={5} />
          ) : notifications.length === 0 ? (
            <EmptyState icon={Bell} title="No notifications yet" description="Order updates and announcements from head office will appear here." />
          ) : filtered.length === 0 ? (
            <EmptyState
              compact
              title={status === 'unread' && !q && type === 'all' ? 'No unread notifications' : 'No notifications match'}
              description={status === 'unread' && !q && type === 'all' ? 'You’re all caught up.' : 'Try a different search or type.'}
              action={{ label: 'Clear filters', onClick: () => { setParams(new URLSearchParams(), { replace: true }); setSelected([]); } }}
            />
          ) : (
            <ul className="divide-y">
              {filtered.map((n) => {
                const meta = typeMeta(n.type);
                const Icon = meta.icon;
                const urgent = n.priority === 'high' || n.priority === 'urgent';
                return (
                  <li key={n.id} className={cn('flex items-start gap-3 px-4 py-3.5', !n.is_read && 'bg-primary/[0.03]')}>
                    <Checkbox
                      className="mt-1"
                      checked={selected.includes(n.id)}
                      onCheckedChange={() => toggle(n.id)}
                      aria-label={`Select “${n.title}”`}
                    />
                    <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md border bg-card text-muted-foreground">
                      <Icon className="size-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {!n.is_read && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                        <p className={cn('text-sm', n.is_read ? 'font-medium text-foreground/80' : 'font-semibold')}>{n.title}</p>
                        {urgent && <Badge variant="warning">High priority</Badge>}
                      </div>
                      <p className="mt-0.5 text-sm text-muted-foreground">{n.message}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{meta.label}</span>
                        <span title={dateTime(n.created_at)}>{relative(n.created_at)}</span>
                        {n.related_order && (
                          <span className="inline-flex items-center gap-1">
                            <Package className="size-3.5" aria-hidden="true" />
                            <span className="font-mono">{n.related_order.order_number}</span>
                            {n.related_order.total_amount != null && <span className="num">· {peso(n.related_order.total_amount)}</span>}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {n.action_url && (
                        <Button asChild size="sm" variant="outline">
                          <Link to={n.action_url} onClick={() => !n.is_read && markAsRead.mutate(n.id)}>
                            View
                          </Link>
                        </Button>
                      )}
                      {!n.is_read && (
                        <Button size="icon" variant="ghost" className="size-8" aria-label="Mark as read" title="Mark as read" onClick={() => markAsRead.mutate(n.id)}>
                          <CheckCheck aria-hidden="true" />
                        </Button>
                      )}
                      <Button size="icon" variant="ghost" className="size-8 text-muted-foreground" aria-label="Delete notification" title="Delete" onClick={() => setConfirmDelete([n.id])}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        </div>
      </PageBody>

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {confirmDelete && confirmDelete.length > 1 ? plural(confirmDelete.length, 'notification') : 'this notification'}?</AlertDialogTitle>
            <AlertDialogDescription>
              Deleted notifications are removed from your list only. The orders and records they refer to are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmDelete) remove.mutate(confirmDelete);
                setConfirmDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default NotificationsPage;
