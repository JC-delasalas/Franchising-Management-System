import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Building, Home, MapPin, MoreHorizontal, Plus } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { AddressesAPI, CreateAddressData } from '@/api/addresses';

type Addr = Awaited<ReturnType<typeof AddressesAPI.getAddresses>>[number];

const TYPE_LABEL: Record<CreateAddressData['address_type'], string> = {
  both: 'Delivery and billing',
  shipping: 'Delivery',
  billing: 'Billing',
};

const empty = (): CreateAddressData => ({
  address_type: 'both',
  recipient_name: '',
  company_name: '',
  address_line_1: '',
  address_line_2: '',
  city: '',
  state_province: '',
  postal_code: '',
  country: 'Philippines',
  phone_number: '',
  delivery_instructions: '',
  nickname: '',
  is_default: false,
});

const AddressManagement: React.FC = () => {
  const { toast } = useToast();
  const [dialog, setDialog] = useState<{ mode: 'add' | 'edit'; id?: string } | null>(null);
  const [removing, setRemoving] = useState<Addr | null>(null);
  const [form, setForm] = useState<CreateAddressData>(empty());
  const [formError, setFormError] = useState<string | null>(null);

  const { data: addresses = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => AddressesAPI.getAddresses(),
  });
  const provinces = AddressesAPI.getPhilippineProvinces();

  const fail = (title: string) => (e: unknown) =>
    toast({ title, description: e instanceof Error ? e.message : 'Please try again.', variant: 'destructive' });

  const save = useMutation({
    mutationFn: async (d: CreateAddressData) =>
      dialog?.mode === 'edit' && dialog.id ? AddressesAPI.updateAddress(dialog.id, d) : AddressesAPI.createAddress(d),
    onSuccess: () => {
      toast({ title: dialog?.mode === 'edit' ? 'Address updated' : 'Address added' });
      setDialog(null);
      setForm(empty());
      refetch();
    },
    onError: fail("Couldn't save the address"),
  });

  const remove = useMutation({
    mutationFn: AddressesAPI.deleteAddress,
    onSuccess: () => {
      toast({ title: 'Address removed' });
      setRemoving(null);
      refetch();
    },
    onError: fail("Couldn't remove the address"),
  });

  const makeDefault = useMutation({
    mutationFn: ({ id, type }: { id: string; type: CreateAddressData['address_type'] }) => AddressesAPI.setDefaultAddress(id, type),
    onSuccess: () => {
      toast({ title: 'Default address updated', description: 'New orders will deliver here unless you choose another.' });
      refetch();
    },
    onError: fail("Couldn't change the default"),
  });

  const openAdd = () => {
    setForm({ ...empty(), is_default: addresses.length === 0 });
    setFormError(null);
    setDialog({ mode: 'add' });
  };
  const openEdit = (a: Addr) => {
    setForm({
      address_type: a.address_type,
      recipient_name: a.recipient_name,
      company_name: a.company_name || '',
      address_line_1: a.address_line_1,
      address_line_2: a.address_line_2 || '',
      city: a.city,
      state_province: a.state_province,
      postal_code: a.postal_code,
      country: a.country || 'Philippines',
      phone_number: a.phone_number || '',
      delivery_instructions: a.delivery_instructions || '',
      nickname: a.nickname || '',
      is_default: a.is_default,
    });
    setFormError(null);
    setDialog({ mode: 'edit', id: a.id });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors = AddressesAPI.validateAddressData(form);
    if (errors.length) {
      setFormError(errors[0].replace('State/Province', 'Province'));
      return;
    }
    setFormError(null);
    save.mutate(form);
  };

  const input = (k: keyof CreateAddressData, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`addr-${k}`}>{label}</Label>
      <Input id={`addr-${k}`} value={(form[k] as string) ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...props} />
    </div>
  );

  return (
    <>
      <PageHeader
        title="Delivery addresses"
        description="Where head office delivers your supply orders, and the address on your billing documents."
        actions={
          <Button size="sm" onClick={openAdd}>
            <Plus aria-hidden="true" />
            Add address
          </Button>
        }
      />
      <PageBody>
        <div className="max-w-3xl">
          <Panel title="Saved addresses" description="Your default is preselected at checkout">
            {isError ? (
              <ErrorState title="We couldn't load your addresses." onRetry={() => refetch()} />
            ) : isLoading ? (
              <RowsSkeleton rows={3} />
            ) : addresses.length === 0 ? (
              <EmptyState
                icon={MapPin}
                title="No saved addresses yet"
                description="Add your branch address so supply orders can be delivered."
                action={{ label: 'Add address', onClick: openAdd }}
              />
            ) : (
              <ul className="divide-y">
                {addresses.map((a) => {
                  const display = AddressesAPI.formatAddressDisplay(a);
                  const Icon = a.company_name ? Building : Home;
                  return (
                    <li key={a.id} className="flex items-start gap-3 px-4 py-3">
                      <div className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                        <Icon className="size-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium">{display.title}</p>
                          <Badge variant="neutral">{TYPE_LABEL[a.address_type] ?? a.address_type}</Badge>
                          {a.is_default && <Badge variant="info">Default</Badge>}
                        </div>
                        <p className="mt-0.5 text-sm text-muted-foreground">{display.fullAddress}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {[a.recipient_name, a.company_name, a.phone_number].filter(Boolean).join(' · ')}
                        </p>
                        {a.delivery_instructions && <p className="mt-1 text-xs text-muted-foreground">Note: {a.delivery_instructions}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {!a.is_default && (
                          <Button variant="outline" size="sm" onClick={() => makeDefault.mutate({ id: a.id, type: a.address_type })} disabled={makeDefault.isPending}>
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
                            <DropdownMenuItem onSelect={() => openEdit(a)}>Edit…</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setRemoving(a)}>
                              Remove…
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </PageBody>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <DialogHeader>
              <DialogTitle>{dialog?.mode === 'edit' ? 'Edit address' : 'Add address'}</DialogTitle>
              <DialogDescription>Use the branch’s receiving address so riders can find it.</DialogDescription>
            </DialogHeader>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="addr-type">Use for</Label>
                <Select value={form.address_type} onValueChange={(v) => setForm({ ...form, address_type: v as CreateAddressData['address_type'] })}>
                  <SelectTrigger id="addr-type">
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
              {input('nickname', 'Label (optional)', { placeholder: 'e.g. Makati branch' })}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {input('recipient_name', 'Receiving person')}
              {input('company_name', 'Business name (optional)')}
            </div>
            {input('address_line_1', 'Street address', { placeholder: 'Unit, building, street' })}
            {input('address_line_2', 'Barangay / landmark (optional)')}
            <div className="grid gap-3 sm:grid-cols-3">
              {input('city', 'City / municipality')}
              <div className="space-y-1.5">
                <Label htmlFor="addr-province">Province</Label>
                <Select value={form.state_province} onValueChange={(v) => setForm({ ...form, state_province: v })}>
                  <SelectTrigger id="addr-province">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {provinces.map((p) => (
                      <SelectItem key={p} value={p}>
                        {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {input('postal_code', 'ZIP code', { inputMode: 'numeric', maxLength: 4, placeholder: '1226' })}
            </div>
            {input('phone_number', 'Contact number (optional)', { inputMode: 'tel', placeholder: '09XX XXX XXXX' })}
            <div className="space-y-1.5">
              <Label htmlFor="addr-notes">Delivery notes (optional)</Label>
              <Textarea
                id="addr-notes"
                rows={2}
                value={form.delivery_instructions ?? ''}
                onChange={(e) => setForm({ ...form, delivery_instructions: e.target.value })}
                placeholder="e.g. Receiving bay at the back, 8 AM to 5 PM"
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="addr-default" checked={!!form.is_default} onCheckedChange={(c) => setForm({ ...form, is_default: !!c })} />
              <Label htmlFor="addr-default" className="font-normal">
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
                {save.isPending ? 'Saving…' : dialog?.mode === 'edit' ? 'Save changes' : 'Add address'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this address?</AlertDialogTitle>
            <AlertDialogDescription>
              {removing ? AddressesAPI.formatAddressDisplay(removing).title : ''} will no longer appear at checkout. Orders already placed keep their delivery address.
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

export default AddressManagement;
