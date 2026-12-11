import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { useAuth, updateUserProfile, signOut } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { date, dateTime } from '@/lib/format';

/**
 * Account profile. Only fields that exist on user_profiles and that the user may
 * change themselves (name, mobile number) are editable — data minimisation
 * (RA 10173). Role and status are managed by head office; the DB trigger
 * protect_profile_privileges enforces that.
 */

const ROLE_LABEL: Record<string, string> = {
  franchisor: 'Head office',
  admin: 'Head office administrator',
  franchisee: 'Franchisee',
  staff: 'Branch staff',
  user: 'User',
};

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0">{children}</dd>
  </div>
);

const UserProfile: React.FC = () => {
  const { user, role, isLoading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [nameError, setNameError] = useState('');
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);

  useEffect(() => {
    setFullName(user?.full_name ?? '');
    setPhone(user?.phone ?? '');
  }, [user?.full_name, user?.phone]);

  const dirty = !!user && (fullName.trim() !== (user.full_name ?? '') || phone.trim() !== (user.phone ?? ''));

  const updateProfile = useMutation({
    mutationFn: () => updateUserProfile({ full_name: fullName.trim(), phone: phone.trim() || null }),
    onSuccess: () => {
      toast({ title: 'Profile saved', description: 'Head office will see your updated name and number.' });
      queryClient.invalidateQueries({ queryKey: ['user-profile'] });
    },
    onError: (error: Error) => {
      toast({ title: 'Profile not saved', description: error.message || 'Try again.', variant: 'destructive' });
    },
  });

  const logout = useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      queryClient.clear();
      localStorage.clear();
      sessionStorage.clear();
      navigate('/login', { replace: true });
    },
    onError: (error: Error) => {
      toast({ title: 'Sign-out did not complete', description: error.message || 'Try again.', variant: 'destructive' });
    },
  });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setNameError('Enter your full name.');
      document.getElementById('full_name')?.focus();
      return;
    }
    setNameError('');
    updateProfile.mutate();
  };

  const header = (
    <PageHeader
      title="Profile"
      description="Your name and contact details as head office sees them."
      actions={
        <Button variant="outline" size="sm" onClick={() => setShowLogoutDialog(true)}>
          <LogOut aria-hidden="true" />
          Sign out
        </Button>
      }
    />
  );

  if (isLoading) {
    return (
      <>
        {header}
        <PageBody>
        <div className="max-w-[880px] space-y-6">
          <Panel title="Personal details">
            <RowsSkeleton rows={3} />
          </Panel>
          </div>
      </PageBody>
      </>
    );
  }

  if (!user) {
    return (
      <>
        {header}
        <PageBody>
        <div className="max-w-[880px] space-y-6">
          <Panel title="Personal details">
            <ErrorState title="We couldn't load your profile." onRetry={() => queryClient.invalidateQueries({ queryKey: ['user-profile'] })} />
          </Panel>
          </div>
      </PageBody>
      </>
    );
  }

  const roleLabel = ROLE_LABEL[role ?? ''] ?? 'User';

  return (
    <>
      {header}
      <PageBody>
        <div className="max-w-[880px] space-y-6">
        <Panel title="Personal details" description="Used on sales reports, orders and requests you submit">
          <form onSubmit={save} noValidate className="max-w-[560px] space-y-5 p-4">
            <div className="space-y-1.5">
              <Label htmlFor="full_name">Full name</Label>
              <Input
                id="full_name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                aria-invalid={!!nameError}
                aria-describedby={nameError ? 'full_name-error' : undefined}
              />
              {nameError && (
                <p id="full_name-error" className="text-xs text-destructive">
                  {nameError}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Mobile number</Label>
              <Input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+63 9XX XXX XXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-describedby="phone-help"
              />
              <p id="phone-help" className="text-xs text-muted-foreground">
                Head office uses this to reach you about orders and reports. Optional.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={user.email ?? ''} readOnly disabled aria-describedby="email-help" />
              <p id="email-help" className="text-xs text-muted-foreground">
                This is your sign-in email. To change it, ask head office.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Button type="submit" disabled={updateProfile.isPending || !dirty}>
                {updateProfile.isPending ? 'Saving…' : 'Save changes'}
              </Button>
              {dirty && !updateProfile.isPending && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setFullName(user.full_name ?? '');
                    setPhone(user.phone ?? '');
                    setNameError('');
                  }}
                >
                  Discard
                </Button>
              )}
            </div>
          </form>
        </Panel>

        <Panel title="Account" description="Managed by head office">
          <dl className="divide-y">
            <Row label="Role">{roleLabel}</Row>
            <Row label="Status">
              <StatusBadge status={user.status} />
            </Row>
            <Row label="Time zone">{user.timezone === 'Asia/Manila' ? 'Philippine time (Asia/Manila)' : user.timezone || '—'}</Row>
            <Row label="Last sign-in">
              <span title={user.last_login_at ? dateTime(user.last_login_at) : undefined}>
                {user.last_login_at ? dateTime(user.last_login_at) : '—'}
              </span>
            </Row>
            <Row label="Member since">{date(user.created_at)}</Row>
          </dl>
        </Panel>

        <Panel
          title="Notifications"
          description="Choose which updates you receive and how"
          actions={
            <Button asChild variant="outline" size="sm">
              <Link to="/notification-settings">Notification settings</Link>
            </Button>
          }
        >
          <p className="px-4 py-3 text-sm text-muted-foreground">
            Order updates and announcements always appear in{' '}
            <Link to="/notifications" className="font-medium text-foreground hover:underline">
              Notifications
            </Link>
            .
          </p>
        </Panel>
        </div>
      </PageBody>

      <AlertDialog open={showLogoutDialog} onOpenChange={setShowLogoutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out of FranchiseHub?</AlertDialogTitle>
            <AlertDialogDescription>Anything you haven’t submitted, such as items in your cart, stays saved to your account.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => logout.mutate()} disabled={logout.isPending}>
              {logout.isPending ? 'Signing out…' : 'Sign out'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default UserProfile;
