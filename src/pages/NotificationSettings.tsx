import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { NotificationsAPI, NotificationPreferences } from '@/api/notifications';

type Key = keyof NotificationPreferences;

const GROUPS: { title: string; description: string; items: { key: Key; label: string; help: string }[] }[] = [
  {
    title: 'Channels',
    description: 'How we reach you. In-app notifications always stay on.',
    items: [
      { key: 'email_notifications', label: 'Email', help: 'Send a copy of notifications to your account email.' },
      { key: 'push_notifications', label: 'Browser notifications', help: 'Show a notification in this browser when something needs you.' },
    ],
  },
  {
    title: 'Orders and stock',
    description: 'Updates about supply orders you placed.',
    items: [
      { key: 'order_updates', label: 'Order updates', help: 'When an order is approved, returned, shipped or delivered.' },
      { key: 'low_stock_alerts', label: 'Low stock reminders', help: 'When an item at your branch falls below its reorder level.' },
    ],
  },
  {
    title: 'From head office',
    description: 'Announcements and news.',
    items: [
      { key: 'system_announcements', label: 'Announcements', help: 'Operational notices from head office, such as schedule or policy changes.' },
      { key: 'marketing_notifications', label: 'Promotions and campaigns', help: 'Upcoming brand campaigns and marketing materials.' },
    ],
  },
];

const NotificationSettings: React.FC = () => {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: prefs, isLoading, isError, refetch } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: NotificationsAPI.getNotificationPreferences,
  });

  const update = useMutation({
    mutationFn: NotificationsAPI.updateNotificationPreferences,
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: ['notification-preferences'] });
      const prev = qc.getQueryData(['notification-preferences']);
      qc.setQueryData(['notification-preferences'], next);
      return { prev };
    },
    onSuccess: () => toast({ title: 'Preference saved' }),
    onError: (e: unknown, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(['notification-preferences'], ctx.prev);
      toast({ title: "Couldn't save your preference", description: e instanceof Error ? e.message : 'Please try again.', variant: 'destructive' });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notification-preferences'] }),
  });

  const set = (key: Key, value: boolean) => prefs && update.mutate({ ...prefs, [key]: value });

  return (
    <>
      <PageHeader title="Notification settings" description="Choose what we notify you about. Changes save automatically." />
      <PageBody>
        <div className="max-w-[720px] space-y-6">
          {isError || (!isLoading && !prefs) ? (
            <div className="rounded-lg border bg-card">
              <ErrorState title="We couldn't load your notification settings." onRetry={() => refetch()} />
            </div>
          ) : (
            GROUPS.map((g) => (
              <Panel key={g.title} title={g.title} description={g.description}>
                {isLoading || !prefs ? (
                  <RowsSkeleton rows={g.items.length} />
                ) : (
                  <ul className="divide-y">
                    {g.items.map((it) => (
                      <li key={it.key} className="flex items-center justify-between gap-6 px-4 py-3">
                        <div className="min-w-0">
                          <Label htmlFor={`pref-${it.key}`} className="text-sm font-medium">
                            {it.label}
                          </Label>
                          <p id={`pref-${it.key}-help`} className="mt-0.5 text-xs text-muted-foreground">
                            {it.help}
                          </p>
                        </div>
                        <Switch
                          id={`pref-${it.key}`}
                          aria-describedby={`pref-${it.key}-help`}
                          checked={!!prefs[it.key]}
                          onCheckedChange={(c) => set(it.key, c)}
                          disabled={update.isPending}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            ))
          )}
        </div>
      </PageBody>
    </>
  );
};

export default NotificationSettings;
