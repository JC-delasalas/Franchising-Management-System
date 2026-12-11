import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PackageSearch, Search, ShoppingBasket } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton, Segmented } from '@/components/app-shell/primitives';
import { StatusBadge } from '@/components/app-shell/StatusBadge';
import { QtyStepper } from '@/components/ordering/QtyStepper';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useRealTimeInventory } from '@/hooks/useRealTimeInventory';
import { useRealTimeOrders } from '@/hooks/useRealTimeData';
import { OrderService } from '@/services/OrderService';
import { supabase } from '@/lib/supabase';
import { date, dateTime, integer, peso, plural } from '@/lib/format';

/**
 * Quick reorder: restock items the branch already carries. The order is created
 * as "Awaiting approval" — head office reviews it before anything is prepared.
 * NOTE: order-creation logic (handleCheckout / OrderService) is verified; presentation only.
 */
interface CartItem {
  product_id: string;
  name: string;
  sku: string;
  category: string;
  current_stock: number;
  reorder_level: number;
  price: number;
  quantity: number;
}

type StockStatus = 'Critical' | 'Low' | 'Good';
const STOCK_BADGE: Record<StockStatus, { label: string; variant: 'danger' | 'warning' | 'neutral' }> = {
  Critical: { label: 'Out of stock', variant: 'danger' },
  Low: { label: 'Low', variant: 'warning' },
  Good: { label: 'In stock', variant: 'neutral' },
};

const InventoryOrder = () => {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [params, setParams] = useSearchParams();
  const view = (params.get('view') === 'all' ? 'all' : 'low') as 'low' | 'all';
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const locationId = user?.metadata?.primary_location_id;

  const { inventory, isLoading: inventoryLoading, error: inventoryError } = useRealTimeInventory(locationId);
  const { orders, isLoading: ordersLoading } = useRealTimeOrders({ locationId });

  // The inventory hook joins product name/SKU only; list prices and units come from the catalog.
  const { data: productInfo } = useQuery({
    queryKey: ['reorder-product-info'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('id, price, unit_of_measure');
      if (error) throw error;
      return new Map((data ?? []).map((p) => [p.id as string, { price: Number(p.price) || 0, unit: (p.unit_of_measure as string) ?? 'unit' }]));
    },
    staleTime: 5 * 60 * 1000,
  });

  const createOrderMutation = useMutation({
    mutationFn: (data: Parameters<typeof OrderService.createOrderWithValidation>[0]) =>
      OrderService.createOrderWithValidation(data),
    onSuccess: () => {
      toast({
        title: 'Reorder sent to head office',
        description: "It's awaiting approval. We'll notify you once it's reviewed.",
      });
      setCart([]);
      queryClient.invalidateQueries({ queryKey: ['orders', locationId] });
      queryClient.invalidateQueries({ queryKey: ['inventory', locationId] });
    },
    onError: (error: any) => {
      toast({
        title: "Your reorder wasn't placed",
        description: error.message || 'Check your connection, then try again.',
        variant: 'destructive',
      });
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- hook rows carry DB columns beyond its declared type
  const inventoryItems = ((inventory ?? []) as any[]).map((item) => {
    const product = item.products ?? item.product;
    const info = productInfo?.get(item.product_id);
    return {
      product_id: item.product_id as string,
      name: (product?.name as string) || 'Unnamed product',
      sku: (product?.sku as string) || '',
      category: (product?.category as string) || 'Uncategorized',
      unit: info?.unit ?? 'unit',
      current_stock: Number(item.available_quantity ?? 0),
      reorder_level: Number(item.reorder_level ?? 0),
      price: info?.price ?? Number(product?.price ?? 0),
      status: (item.available_quantity <= 0 ? 'Critical' : item.available_quantity <= item.reorder_level ? 'Low' : 'Good') as StockStatus,
    };
  });

  const needsReorder = inventoryItems.filter((i) => i.status !== 'Good');
  const filteredItems = (view === 'low' ? needsReorder : inventoryItems).filter((item) => {
    const s = searchTerm.toLowerCase();
    return item.name.toLowerCase().includes(s) || item.sku.toLowerCase().includes(s);
  });

  const addToCart = (item: (typeof inventoryItems)[0]) => {
    const existingItem = cart.find((cartItem) => cartItem.product_id === item.product_id);
    if (existingItem) {
      setCart(cart.map((c) => (c.product_id === item.product_id ? { ...c, quantity: c.quantity + 1 } : c)));
    } else {
      setCart([...cart, { ...item, quantity: 1 }]);
    }
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart(cart.filter((item) => item.product_id !== productId));
    } else {
      setCart(cart.map((item) => (item.product_id === productId ? { ...item, quantity } : item)));
    }
  };

  const getTotalAmount = () => cart.reduce((total, item) => total + item.price * item.quantity, 0);

  const handleCheckout = () => {
    if (cart.length === 0) {
      toast({ title: 'Your reorder list is empty', description: 'Add at least one item first.', variant: 'destructive' });
      return;
    }

    if (!locationId) {
      toast({
        title: 'No branch linked to your account',
        description: 'Please contact head office so they can link your branch.',
        variant: 'destructive',
      });
      return;
    }

    const orderData = {
      franchise_location_id: locationId,
      order_type: 'inventory' as const,
      priority: 'normal' as const,
      items: cart.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: item.price,
      })),
      special_instructions: 'Inventory restock order from franchisee dashboard',
    };

    createOrderMutation.mutate(orderData);
  };

  const inCart = useMemo(() => new Map(cart.map((c) => [c.product_id, c.quantity])), [cart]);
  const unitOf = (id: string) => productInfo?.get(id)?.unit ?? 'unit';

  return (
    <>
      <PageHeader
        title="Quick reorder"
        description="Restock items your branch already carries. Reorders go to head office for approval."
        meta={
          !inventoryLoading && !inventoryError ? (
            <span>{needsReorder.length ? `${plural(needsReorder.length, 'item')} at or below reorder level` : 'All items are above reorder level'}</span>
          ) : undefined
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/product-catalog">Browse full catalog</Link>
          </Button>
        }
      />

      <PageBody>
        <div className="grid items-start gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <Panel
              title="Branch stock"
              description="Stock on hand at your branch, compared with its reorder level."
              actions={
                <Segmented
                  label="Show items"
                  value={view}
                  onChange={(v) => setParams(v === 'all' ? { view: 'all' } : {}, { replace: true })}
                  options={[
                    { value: 'low', label: `Needs reorder${needsReorder.length ? ` (${needsReorder.length})` : ''}` },
                    { value: 'all', label: 'All items' },
                  ]}
                />
              }
            >
              <div className="border-b px-4 py-3">
                <div className="relative max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    type="search"
                    aria-label="Search stock items"
                    placeholder="Search by name or SKU"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-9 pl-9"
                  />
                </div>
              </div>

              {inventoryLoading ? (
                <RowsSkeleton rows={6} />
              ) : inventoryError ? (
                <ErrorState
                  title="We couldn't load your branch stock."
                  onRetry={() => queryClient.invalidateQueries({ queryKey: ['inventory', locationId] })}
                />
              ) : inventoryItems.length === 0 ? (
                <EmptyState
                  icon={PackageSearch}
                  title="No stock records for your branch yet"
                  description="Head office sets up which items your branch carries. You can still order from the full catalog."
                  action={{ label: 'Browse full catalog', href: '/product-catalog' }}
                />
              ) : filteredItems.length === 0 ? (
                searchTerm ? (
                  <EmptyState compact title="No items match your search" action={{ label: 'Clear search', onClick: () => setSearchTerm('') }} />
                ) : (
                  <EmptyState
                    compact
                    title="Nothing needs reordering right now"
                    description="Every item is above its reorder level."
                    action={{ label: 'Show all items', onClick: () => setParams({ view: 'all' }, { replace: true }) }}
                  />
                )
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">On hand</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Reorder at</TableHead>
                      <TableHead className="hidden sm:table-cell">Stock</TableHead>
                      <TableHead className="hidden text-right md:table-cell">Price (₱)</TableHead>
                      <TableHead className="w-[1%] text-right">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredItems.map((item) => {
                      const qty = inCart.get(item.product_id) ?? 0;
                      const badge = STOCK_BADGE[item.status];
                      return (
                        <TableRow key={item.product_id}>
                          <TableCell className="max-w-[260px]">
                            <p className="truncate font-medium">{item.name}</p>
                            <p className="font-mono text-xs text-muted-foreground">{item.sku || '—'}</p>
                            <Badge variant={badge.variant} className="mt-1 sm:hidden">
                              {badge.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="num whitespace-nowrap text-right">
                            {integer(item.current_stock)} <span className="text-muted-foreground">{item.unit}</span>
                          </TableCell>
                          <TableCell className="num hidden text-right text-muted-foreground sm:table-cell">{integer(item.reorder_level)}</TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <Badge variant={badge.variant}>{badge.label}</Badge>
                          </TableCell>
                          <TableCell className="num hidden whitespace-nowrap text-right md:table-cell">{peso(item.price)}</TableCell>
                          <TableCell className="text-right">
                            {qty > 0 ? (
                              <QtyStepper
                                label={`reorder quantity of ${item.name}`}
                                value={qty}
                                onChange={(n) => updateQuantity(item.product_id, n)}
                              />
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => addToCart(item)}
                                disabled={item.current_stock <= 0}
                                title={item.current_stock <= 0 ? 'Out-of-stock items are ordered from the product catalog' : undefined}
                              >
                                Add
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Panel>

            <Panel
              title="Recent orders"
              description="Your branch's latest orders and where they are."
              actions={
                <Button asChild variant="ghost" size="sm">
                  <Link to="/orders">View all</Link>
                </Button>
              }
            >
              {ordersLoading ? (
                <RowsSkeleton rows={3} />
              ) : orders && orders.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order</TableHead>
                      <TableHead className="hidden sm:table-cell">Placed</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Items</TableHead>
                      <TableHead className="text-right">Total (₱)</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped hook rows */}
                    {(orders as any[]).slice(0, 5).map((order) => (
                      <TableRow key={order.id}>
                        <TableCell>
                          <Link to={`/orders/${order.id}`} className="whitespace-nowrap font-mono text-xs font-medium text-primary hover:underline">
                            {order.order_number}
                          </Link>
                        </TableCell>
                        <TableCell className="num hidden whitespace-nowrap text-muted-foreground sm:table-cell" title={dateTime(order.created_at)}>
                          {date(order.created_at)}
                        </TableCell>
                        <TableCell className="num hidden text-right sm:table-cell">{integer(order.order_items?.length ?? 0)}</TableCell>
                        <TableCell className="num whitespace-nowrap text-right">{peso(order.total_amount)}</TableCell>
                        <TableCell>
                          <StatusBadge status={order.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <EmptyState compact title="No orders yet" description="Orders you place will show here with their approval status." />
              )}
            </Panel>
          </div>

          <Panel
            title="Reorder list"
            description={cart.length ? plural(cart.length, 'item') : 'Add items from your branch stock'}
            className="lg:sticky lg:top-20"
          >
            {cart.length === 0 ? (
              <EmptyState compact icon={ShoppingBasket} title="Nothing added yet" description="Use Add on any item to start a reorder." />
            ) : (
              <>
                <ul className="divide-y border-b">
                  {cart.map((item) => (
                    <li key={item.product_id} className="space-y-2 px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{item.name}</p>
                          <p className="num text-xs text-muted-foreground">
                            {peso(item.price)} / {unitOf(item.product_id)}
                          </p>
                        </div>
                        <span className="num whitespace-nowrap text-sm font-medium">{peso(item.price * item.quantity)}</span>
                      </div>
                      <QtyStepper
                        label={`reorder quantity of ${item.name}`}
                        value={item.quantity}
                        onChange={(n) => updateQuantity(item.product_id, n)}
                      />
                    </li>
                  ))}
                </ul>
                <div className="flex items-center justify-between gap-3 border-b bg-muted/40 px-4 py-3 text-sm">
                  <span className="font-semibold">
                    Subtotal <span className="font-normal text-muted-foreground">(before VAT)</span>
                  </span>
                  <span className="num font-semibold">{peso(getTotalAmount())}</span>
                </div>
                <div className="space-y-3 p-4">
                  <Button onClick={handleCheckout} className="w-full" disabled={createOrderMutation.isPending}>
                    {createOrderMutation.isPending ? 'Sending reorder…' : 'Send reorder for approval'}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Head office reviews the reorder and confirms the final amount, including VAT and shipping.
                  </p>
                </div>
              </>
            )}
          </Panel>
        </div>
      </PageBody>
    </>
  );
};

export default InventoryOrder;
