import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

/**
 * Supplier network data (head office only — RLS: is_head_office()).
 * Approved suppliers are brand-critical data: branches never edit them (CLAUDE.md rule 1).
 */

export interface SupplierRow {
  id: string;
  name: string;
  code: string | null;
  supplier_type: string | null;
  status: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  address: string | null;
  payment_terms: string | null;
  lead_time_days: number;
  notes: string | null;
  created_at: string;
}

export interface PerformanceRow {
  id: string;
  supplier_id: string;
  period_start: string | null;
  period_end: string | null;
  overall_rating: number | null;
  on_time_delivery_rate: number | null;
  quality_rating: number | null;
}

export interface ContractRow {
  id: string;
  supplier_id: string;
  contract_number: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  terms: string | null;
}

export interface SupplierProductRow {
  id: string;
  supplier_id: string;
  supplier_sku: string | null;
  unit_cost: number | null;
  minimum_order_quantity: number;
  lead_time_days: number | null;
  priority_rank: number;
  active: boolean;
  product: { name: string; sku: string; unit_of_measure: string; category: string | null } | null;
}

export interface PurchaseOrderRow {
  id: string;
  po_number: string;
  supplier_id: string | null;
  franchise_location_id: string | null;
  status: string;
  total_amount: number;
  order_date: string;
  expected_delivery_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export const SUPPLIER_TYPE_LABEL: Record<string, string> = {
  manufacturer: 'Manufacturer',
  distributor: 'Distributor',
  wholesaler: 'Wholesaler',
  primary: 'Primary',
  backup: 'Backup',
  emergency: 'Emergency',
  specialty: 'Specialty',
};

export const supplierTypeLabel = (t?: string | null) =>
  t ? SUPPLIER_TYPE_LABEL[t] ?? t.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '—';

/** Purchase-order statuses → StatusBadge props (status drives tone, label overrides wording). */
export const poStatus = (s: string): { status: string; label?: string } => {
  switch (s) {
    case 'draft':
      return { status: 'draft' };
    case 'sent':
      return { status: 'submitted', label: 'Sent to supplier' };
    case 'acknowledged':
      return { status: 'processing', label: 'Acknowledged' };
    case 'shipped':
      return { status: 'shipped' };
    case 'received':
      return { status: 'delivered', label: 'Received' };
    case 'cancelled':
      return { status: 'cancelled' };
    default:
      return { status: s };
  }
};

/** Contracts ending within this many days are flagged for renewal review (flag only — never auto-renew or end). */
export const RENEWAL_WINDOW = 60;

export const contractStatus = (c: ContractRow, today: string): { status: string; label?: string } => {
  if (c.status !== 'active') return { status: c.status };
  if (c.end_date && c.end_date < today) return { status: 'overdue', label: 'Expired' };
  const left = daysUntil(c.end_date, today);
  if (left !== null && left <= RENEWAL_WINDOW) return { status: 'pending', label: 'Renewal due' };
  return { status: 'active' };
};

/** Still in force today (includes contracts due for renewal). */
export const isContractInForce = (c: ContractRow, today: string) =>
  c.status === 'active' && (!c.end_date || c.end_date >= today) && (!c.start_date || c.start_date <= today);

/** Days between today and a date (positive = in the future). */
export const daysUntil = (d: string | null, today: string) =>
  d ? Math.round((new Date(d).getTime() - new Date(today).getTime()) / 86_400_000) : null;

export function useSuppliers() {
  return useQuery({
    queryKey: ['suppliers'],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('suppliers')
        .select('id, name, code, supplier_type, status, contact_name, contact_email, contact_phone, address, payment_terms, lead_time_days, notes, created_at')
        .order('name');
      if (error) throw error;
      return (data ?? []) as SupplierRow[];
    },
  });
}

export function usePerformance() {
  return useQuery({
    queryKey: ['supplier-performance'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('supplier_performance')
        .select('id, supplier_id, period_start, period_end, overall_rating, on_time_delivery_rate, quality_rating')
        .order('period_end', { ascending: false });
      if (error) throw error;
      return (data ?? []) as PerformanceRow[];
    },
  });
}

export function useContracts() {
  return useQuery({
    queryKey: ['supplier-contracts'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('supplier_contracts')
        .select('id, supplier_id, contract_number, start_date, end_date, status, terms')
        .order('end_date', { ascending: true });
      if (error) throw error;
      return (data ?? []) as ContractRow[];
    },
  });
}

export function useSupplierProducts() {
  return useQuery({
    queryKey: ['supplier-products'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('supplier_products')
        .select('id, supplier_id, supplier_sku, unit_cost, minimum_order_quantity, lead_time_days, priority_rank, active, product:products(name, sku, unit_of_measure, category)')
        .order('priority_rank');
      if (error) throw error;
      return (data ?? []) as unknown as SupplierProductRow[];
    },
  });
}

export function usePurchaseOrders() {
  return useQuery({
    queryKey: ['purchase-orders'],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('purchase_orders')
        .select('id, po_number, supplier_id, franchise_location_id, status, total_amount, order_date, expected_delivery_date, notes, created_at, updated_at')
        .order('order_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as PurchaseOrderRow[];
    },
  });
}

/** Latest performance row per supplier. */
export const latestBySupplier = (rows: PerformanceRow[] | undefined) => {
  const m = new Map<string, PerformanceRow>();
  for (const r of rows ?? []) if (!m.has(r.supplier_id)) m.set(r.supplier_id, r);
  return m;
};

export const rating = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Number(v).toFixed(1)} / 5`);
export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Number(v).toFixed(1)}%`);
