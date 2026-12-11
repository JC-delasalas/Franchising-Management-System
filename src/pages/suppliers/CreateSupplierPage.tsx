import React, { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/use-toast';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel } from '@/components/app-shell/primitives';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/**
 * Head office adds an approved supplier. Approved suppliers are brand-critical
 * data (CLAUDE.md rule 1) — only head office can write (RLS: is_head_office()).
 * We collect business contact details only (Data Privacy Act: no overcollection).
 */

interface FormState {
  name: string;
  code: string;
  supplier_type: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  payment_terms: string;
  lead_time_days: string;
  notes: string;
}

const initial: FormState = {
  name: '',
  code: '',
  supplier_type: 'manufacturer',
  contact_name: '',
  contact_email: '',
  contact_phone: '',
  address: '',
  payment_terms: 'Net 30',
  lead_time_days: '7',
  notes: '',
};

type Errors = Partial<Record<keyof FormState, string>>;

const validate = (f: FormState): Errors => {
  const e: Errors = {};
  if (!f.name.trim()) e.name = 'Enter the supplier’s registered business name.';
  if (!f.code.trim()) e.code = 'Enter a short code, e.g. SUP-NMP.';
  if (!f.contact_name.trim()) e.contact_name = 'Enter a contact person.';
  if (!f.contact_email.trim()) e.contact_email = 'Enter an email address.';
  else if (!/^\S+@\S+\.\S+$/.test(f.contact_email.trim())) e.contact_email = 'Enter a valid email address, e.g. orders@supplier.ph.';
  if (!f.contact_phone.trim()) e.contact_phone = 'Enter a phone number.';
  const lt = Number(f.lead_time_days);
  if (!Number.isInteger(lt) || lt < 1) e.lead_time_days = 'Lead time must be a whole number of days, at least 1.';
  return e;
};

const CreateSupplierPage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const formRef = useRef<HTMLFormElement>(null);

  const create = useMutation({
    mutationFn: async (f: FormState) => {
      const { data, error } = await supabase
        .from('suppliers')
        .insert({
          name: f.name.trim(),
          code: f.code.trim().toUpperCase(),
          supplier_type: f.supplier_type,
          status: 'active',
          contact_name: f.contact_name.trim(),
          contact_email: f.contact_email.trim(),
          contact_phone: f.contact_phone.trim(),
          address: f.address.trim() || null,
          payment_terms: f.payment_terms.trim() || null,
          lead_time_days: Number(f.lead_time_days),
          notes: f.notes.trim() || null,
        })
        .select('id')
        .single();
      if (error) {
        if (error.code === '23505') throw new Error('That supplier code is already in use. Choose a different code.');
        throw error;
      }
      return data as { id: string };
    },
    onSuccess: (d) => {
      toast({ title: 'Supplier added', description: `${form.name.trim()} is now available for purchase orders.` });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      navigate(`/suppliers/${d.id}`);
    },
    onError: (e: Error) => toast({ title: "Couldn't add the supplier", description: e.message, variant: 'destructive' }),
  });

  const set = (k: keyof FormState) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(form);
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus();
      return;
    }
    create.mutate(form);
  };

  const field = (k: keyof FormState, label: string, opts: { type?: string; placeholder?: string; help?: string; inputMode?: 'numeric' | 'email' | 'tel'; optional?: boolean } = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={k}>
        {label}
        {opts.optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
      </Label>
      <Input
        id={k}
        type={opts.type ?? 'text'}
        inputMode={opts.inputMode}
        placeholder={opts.placeholder}
        value={form[k]}
        onChange={(e) => set(k)(e.target.value)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `${k}-error` : opts.help ? `${k}-help` : undefined}
      />
      {errors[k] ? (
        <p id={`${k}-error`} className="text-xs text-destructive">
          {errors[k]}
        </p>
      ) : opts.help ? (
        <p id={`${k}-help`} className="text-xs text-muted-foreground">
          {opts.help}
        </p>
      ) : null}
    </div>
  );

  return (
    <>
      <PageHeader title="Add supplier" description="Add an approved supplier. Branches can order its products through head office once it is linked to products." />
      <PageBody>
        <form ref={formRef} onSubmit={onSubmit} noValidate className="max-w-[720px] space-y-6">
          <Panel title="Business" bodyClassName="space-y-4 p-4">
            {field('name', 'Supplier name', { placeholder: 'e.g. Northern Meat Processors Inc.' })}
            <div className="grid gap-4 sm:grid-cols-2">
              {field('code', 'Supplier code', { placeholder: 'SUP-NMP', help: 'Short unique code used on purchase orders.' })}
              <div className="space-y-1.5">
                <Label htmlFor="supplier_type">Supplier type</Label>
                <Select value={form.supplier_type} onValueChange={set('supplier_type')}>
                  <SelectTrigger id="supplier_type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manufacturer">Manufacturer</SelectItem>
                    <SelectItem value="distributor">Distributor</SelectItem>
                    <SelectItem value="wholesaler">Wholesaler</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {field('address', 'Business address', { optional: true, placeholder: 'Street, barangay, city, province' })}
          </Panel>

          <Panel title="Contact" bodyClassName="space-y-4 p-4">
            {field('contact_name', 'Contact person')}
            <div className="grid gap-4 sm:grid-cols-2">
              {field('contact_email', 'Email', { type: 'email', inputMode: 'email', placeholder: 'orders@supplier.ph' })}
              {field('contact_phone', 'Phone', { type: 'tel', inputMode: 'tel', placeholder: '+63 2 8000 0000' })}
            </div>
          </Panel>

          <Panel title="Terms" bodyClassName="space-y-4 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {field('payment_terms', 'Payment terms', { optional: true, placeholder: 'Net 30' })}
              {field('lead_time_days', 'Standard lead time (days)', { inputMode: 'numeric', help: 'Days from purchase order to delivery.' })}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="notes">
                Notes<span className="ml-1 font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea id="notes" rows={3} value={form.notes} onChange={(e) => set('notes')(e.target.value)} />
            </div>
          </Panel>

          <div className="flex items-center gap-2">
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Adding supplier…' : 'Add supplier'}
            </Button>
            <Button asChild variant="outline">
              <Link to="/suppliers">Cancel</Link>
            </Button>
          </div>
        </form>
      </PageBody>
    </>
  );
};

export default CreateSupplierPage;
