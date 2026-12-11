import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Banknote, Building, CreditCard, MoreHorizontal, Plus, Smartphone } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { PaymentMethodsAPI, CreatePaymentMethodData } from '@/api/paymentMethods';

type PM = Awaited<ReturnType<typeof PaymentMethodsAPI.getPaymentMethods>>[number];

const TYPE_LABEL: Record<CreatePaymentMethodData['type'], string> = {
  bank_transfer: 'Bank transfer',
  gcash: 'GCash',
  credit_card: 'Credit card',
  debit_card: 'Debit card',
  cash_on_delivery: 'Cash on delivery',
};

const ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  bank_transfer: Building,
  credit_card: CreditCard,
  debit_card: CreditCard,
  gcash: Smartphone,
  cash_on_delivery: Banknote,
};

const empty = (): CreatePaymentMethodData => ({
  type: 'bank_transfer',
  provider: '',
  provider_payment_method_id: '',
  is_default: false,
  metadata: {},
});

/** The API needs a provider reference; people don't have one for manual methods, so derive a stable label. */
const withReference = (d: CreatePaymentMethodData): CreatePaymentMethodData => {
  const m = d.metadata ?? {};
  const provider = d.provider?.trim() || m.bank_name || (d.type === 'gcash' ? 'GCash' : m.card_brand) || TYPE_LABEL[d.type];
  const tail = m.account_number?.slice(-4) || m.card_last_four || m.gcash_number?.slice(-4) || '';
  return {
    ...d,
    provider,
    provider_payment_method_id: d.provider_payment_method_id || `manual-${d.type}-${tail || Date.now().toString(36)}`,
  };
};

const PaymentMethods: React.FC = () => {
  const { toast } = useToast();
  const [dialog, setDialog] = useState<{ mode: 'add' | 'edit'; id?: string } | null>(null);
  const [removing, setRemoving] = useState<PM | null>(null);
  const [form, setForm] = useState<CreatePaymentMethodData>(empty());
  const [formError, setFormError] = useState<string | null>(null);

  const { data: methods = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['payment-methods'],
    queryFn: PaymentMethodsAPI.getPaymentMethods,
  });

  const fail = (title: string) => (e: unknown) =>
    toast({ title, description: e instanceof Error ? e.message : 'Please try again.', variant: 'destructive' });

  const save = useMutation({
    mutationFn: async (d: CreatePaymentMethodData) =>
      dialog?.mode === 'edit' && dialog.id ? PaymentMethodsAPI.updatePaymentMethod(dialog.id, d) : PaymentMethodsAPI.createPaymentMethod(d),
    onSuccess: () => {
      toast({ title: dialog?.mode === 'edit' ? 'Payment method updated' : 'Payment method added' });
      setDialog(null);
      setForm(empty());
      refetch();
    },
    onError: fail("Couldn't save the payment method"),
  });

  const remove = useMutation({
    mutationFn: PaymentMethodsAPI.deletePaymentMethod,
    onSuccess: () => {
      toast({ title: 'Payment method removed' });
      setRemoving(null);
      refetch();
    },
    onError: fail("Couldn't remove the payment method"),
  });

  const makeDefault = useMutation({
    mutationFn: PaymentMethodsAPI.setDefaultPaymentMethod,
    onSuccess: () => {
      toast({ title: 'Default payment method updated', description: 'New orders will use it unless you choose another at checkout.' });
      refetch();
    },
    onError: fail("Couldn't change the default"),
  });

  const openAdd = () => {
    setForm({ ...empty(), is_default: methods.length === 0 });
    setFormError(null);
    setDialog({ mode: 'add' });
  };
  const openEdit = (m: PM) => {
    setForm({
      type: m.type,
      provider: m.provider,
      provider_payment_method_id: m.provider_payment_method_id,
      is_default: m.is_default,
      metadata: m.metadata || {},
    });
    setFormError(null);
    setDialog({ mode: 'edit', id: m.id });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const d = withReference(form);
    const errors = PaymentMethodsAPI.validatePaymentMethodData(d);
    if (errors.length) {
      setFormError(errors[0].replace(/^Provider payment method ID is required$/, 'Add the account details below.'));
      return;
    }
    setFormError(null);
    save.mutate(d);
  };

  const meta = (k: string, v: unknown) => setForm((f) => ({ ...f, metadata: { ...f.metadata, [k]: v } }));
  const metaInput = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`pm-${k}`}>{label}</Label>
      <Input id={`pm-${k}`} value={(form.metadata?.[k] as string | number | undefined) ?? ''} onChange={(e) => meta(k, props.type === 'number' ? parseInt(e.target.value) || '' : e.target.value)} {...props} />
    </div>
  );

  return (
    <>
      <PageHeader
        title="Payment methods"
        description="How you pay head office for supply orders. Saved details are only visible to you and head office finance."
        actions={
          <Button size="sm" onClick={openAdd}>
            <Plus aria-hidden="true" />
            Add payment method
          </Button>
        }
      />
      <PageBody>
        <div className="max-w-3xl">
          <Panel title="Saved methods" description="Your default is preselected at checkout">
            {isError ? (
              <ErrorState title="We couldn't load your payment methods." onRetry={() => refetch()} />
            ) : isLoading ? (
              <RowsSkeleton rows={3} />
            ) : methods.length === 0 ? (
              <EmptyState
                icon={CreditCard}
                title="No payment methods yet"
                description="Add a bank account or GCash so checkout is faster. You can still upload proof of payment for each order."
                action={{ label: 'Add payment method', onClick: openAdd }}
              />
            ) : (
              <ul className="divide-y">
                {methods.map((m) => {
                  const display = PaymentMethodsAPI.getPaymentMethodDisplay(m);
                  const Icon = ICON[m.type] ?? CreditCard;
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                        <Icon className="size-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium">{display.title}</p>
                          {m.is_default && <Badge variant="info">Default</Badge>}
                        </div>
                        <p className="num truncate text-xs text-muted-foreground">
                          {TYPE_LABEL[m.type] ?? m.type} · {display.subtitle}
                        </p>
                      </div>
                      {!m.is_default && (
                        <Button variant="outline" size="sm" onClick={() => makeDefault.mutate(m.id)} disabled={makeDefault.isPending}>
                          Make default
                        </Button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8" aria-label={`More actions for ${display.title}`}>
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => openEdit(m)}>Edit…</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setRemoving(m)}>
                            Remove…
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </PageBody>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-w-md">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <DialogHeader>
              <DialogTitle>{dialog?.mode === 'edit' ? 'Edit payment method' : 'Add payment method'}</DialogTitle>
              <DialogDescription>Only what head office needs to match your payments. Never enter a PIN or full card number.</DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label htmlFor="pm-type">Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as CreatePaymentMethodData['type'], metadata: { nickname: form.metadata?.nickname } })}>
                <SelectTrigger id="pm-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TYPE_LABEL).map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {form.type === 'bank_transfer' && (
              <>
                {metaInput('bank_name', 'Bank', { placeholder: 'e.g. BPI, BDO, Metrobank' })}
                {metaInput('account_holder_name', 'Account name')}
                {metaInput('account_number', 'Account number', { inputMode: 'numeric' })}
              </>
            )}
            {form.type === 'gcash' && (
              <>
                {metaInput('gcash_account_name', 'Account name')}
                {metaInput('gcash_number', 'GCash number', { inputMode: 'tel', placeholder: '09XX XXX XXXX' })}
              </>
            )}
            {(form.type === 'credit_card' || form.type === 'debit_card') && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {metaInput('card_brand', 'Card brand', { placeholder: 'Visa, Mastercard' })}
                  {metaInput('card_last_four', 'Last 4 digits', { inputMode: 'numeric', maxLength: 4, placeholder: '1234' })}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {metaInput('card_expiry_month', 'Expiry month', { type: 'number', min: 1, max: 12, placeholder: 'MM' })}
                  {metaInput('card_expiry_year', 'Expiry year', { type: 'number', min: new Date().getFullYear(), placeholder: 'YYYY' })}
                </div>
              </>
            )}
            {metaInput('nickname', 'Nickname (optional)', { placeholder: 'e.g. Branch operating account' })}

            <div className="flex items-center gap-2">
              <Checkbox id="pm-default" checked={form.is_default} onCheckedChange={(c) => setForm({ ...form, is_default: !!c })} />
              <Label htmlFor="pm-default" className="font-normal">
                Use as my default
              </Label>
            </div>

            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? 'Saving…' : dialog?.mode === 'edit' ? 'Save changes' : 'Add payment method'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this payment method?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing ? PaymentMethodsAPI.getPaymentMethodDisplay(removing).title : ''} will no longer appear at checkout. Past orders and payments are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => removing && remove.mutate(removing.id)}>{remove.isPending ? 'Removing…' : 'Remove'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default PaymentMethods;
