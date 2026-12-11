import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Package, Search, ShoppingCart, X } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { QtyStepper } from '@/components/ordering/QtyStepper';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { ProductsAPI, ProductCatalogItem } from '@/api/products';
import { CartAPI } from '@/api/cart';
import { queryKeys } from '@/lib/queryClient';
import { integer, peso, plural } from '@/lib/format';

/**
 * Product catalog.
 * - Franchisees: order head-office approved supplies for their branch. Orders are
 *   reviewed by head office before they are fulfilled (no auto-approval).
 * - Head office: read-only view of what branches can order. Prices are set by head
 *   office only; branches never edit prices here (brand-critical data).
 */
const ALL = 'all';

const ProductCatalog: React.FC = () => {
  const { role } = useAuth();
  const isBranch = role === 'franchisee';
  const { toast } = useToast();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();

  const q = params.get('q') ?? '';
  const category = params.get('category') ?? ALL;
  const brand = params.get('brand') ?? ALL;

  // Search box is local for typing; the URL is updated after a short pause.
  const [searchInput, setSearchInput] = useState(q);
  useEffect(() => setSearchInput(q), [q]);
  useEffect(() => {
    if (searchInput === q) return;
    const t = setTimeout(() => setParam('q', searchInput.trim()), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value || value === ALL) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const clearFilters = () => {
    setSearchInput('');
    setParams({}, { replace: true });
  };
  const hasFilters = !!q || category !== ALL || brand !== ALL;

  const { data: products = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['catalog-products', q, category, brand],
    queryFn: () =>
      ProductsAPI.getCatalogProducts({
        search: q || undefined,
        category: category !== ALL ? category : undefined,
        brand: brand !== ALL ? brand : undefined,
      }),
  });

  const { data: categories = [] } = useQuery({ queryKey: ['product-categories'], queryFn: ProductsAPI.getCategories });
  const { data: brands = [] } = useQuery({ queryKey: ['product-brands'], queryFn: ProductsAPI.getBrands });

  const { data: cartCount = 0 } = useQuery({
    queryKey: queryKeys.cart.count,
    queryFn: CartAPI.getCartItemCount,
    enabled: isBranch,
    retry: 1,
    staleTime: 15 * 1000,
    throwOnError: false,
    refetchOnWindowFocus: false,
  });

  // Quantities currently in the cart (from the catalog query) and draft quantities typed per row.
  const [cartQty, setCartQty] = useState<Map<string, number>>(new Map());
  const [draftQty, setDraftQty] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const m = new Map<string, number>();
    products.forEach((p) => {
      if (p.in_cart && p.cart_quantity) m.set(p.id, p.cart_quantity);
    });
    setCartQty(m);
  }, [products]);

  const refreshCart = () => {
    qc.invalidateQueries({ queryKey: queryKeys.cart.count });
    qc.invalidateQueries({ queryKey: queryKeys.cart.summary });
    qc.invalidateQueries({ queryKey: queryKeys.cart.validation });
    qc.invalidateQueries({ queryKey: ['shell-badges'] });
  };

  const minQty = (p: ProductCatalogItem) => Math.max(1, p.minimum_order_qty ?? 1);

  const addToCart = async (p: ProductCatalogItem) => {
    const qty = draftQty[p.id] ?? minQty(p);
    if (p.maximum_order_qty && qty > p.maximum_order_qty) {
      toast({
        title: 'Quantity is above the order limit',
        description: `${p.name} can be ordered up to ${integer(p.maximum_order_qty)} ${p.unit_of_measure} per order.`,
        variant: 'destructive',
      });
      return;
    }
    setBusy(p.id);
    try {
      await CartAPI.addToCart(p.id, qty);
      setCartQty((prev) => new Map(prev).set(p.id, (prev.get(p.id) ?? 0) + qty));
      toast({ title: 'Added to cart', description: `${integer(qty)} ${p.unit_of_measure} · ${p.name}` });
      refreshCart();
    } catch {
      toast({ title: "Couldn't add to cart", description: 'Check your connection, then try again.', variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const updateCartQty = async (p: ProductCatalogItem, next: number) => {
    setBusy(p.id);
    try {
      const item = await CartAPI.getCartItemForProduct(p.id);
      if (!item) return;
      if (next <= 0) {
        await CartAPI.removeFromCart(item.id);
        setCartQty((prev) => {
          const m = new Map(prev);
          m.delete(p.id);
          return m;
        });
        toast({ title: 'Removed from cart', description: p.name });
      } else {
        if (p.maximum_order_qty && next > p.maximum_order_qty) return;
        await CartAPI.updateCartItemQuantity(item.id, next);
        setCartQty((prev) => new Map(prev).set(p.id, next));
      }
      refreshCart();
    } catch {
      toast({ title: "Couldn't update the quantity", description: 'Check your connection, then try again.', variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const countLabel = useMemo(() => plural(products.length, 'product'), [products.length]);

  return (
    <>
      <PageHeader
        title="Product catalog"
        description={
          isBranch
            ? 'Supplies approved by head office for your branch. Orders are reviewed by head office before they are prepared.'
            : 'Products branches can order. Prices and order limits are set by head office.'
        }
        meta={<span>Prices in PHP, before 12% VAT</span>}
        actions={
          isBranch ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/cart">
                <ShoppingCart aria-hidden="true" />
                View cart{cartCount > 0 ? ` (${integer(cartCount)})` : ''}
              </Link>
            </Button>
          ) : undefined
        }
      />

      <PageBody>
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative md:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              aria-label="Search products"
              placeholder="Search by name or SKU"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="h-9 pl-9"
            />
          </div>
          <Select value={category} onValueChange={(v) => setParam('category', v)}>
            <SelectTrigger className="h-9 md:w-48" aria-label="Category">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All categories</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={brand} onValueChange={(v) => setParam('brand', v)}>
            <SelectTrigger className="h-9 md:w-48" aria-label="Brand">
              <SelectValue placeholder="All brands" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All brands</SelectItem>
              {brands.map((b) => (
                <SelectItem key={b} value={b}>
                  {b}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="self-start md:self-auto">
              <X aria-hidden="true" />
              Clear filters
            </Button>
          )}
        </div>

        <Panel
          title="Products"
          description={isLoading ? 'Loading…' : hasFilters ? `${countLabel} match your filters` : countLabel}
        >
          {isError ? (
            <ErrorState title="We couldn't load the catalog." onRetry={() => refetch()} />
          ) : isLoading ? (
            <RowsSkeleton rows={8} />
          ) : products.length === 0 ? (
            hasFilters ? (
              <EmptyState
                icon={Search}
                title="No products match your filters"
                description="Try a different search term or category."
                action={{ label: 'Clear filters', onClick: clearFilters }}
              />
            ) : (
              <EmptyState
                icon={Package}
                title="No products in the catalog yet"
                description={isBranch ? 'Head office has not published any products for ordering.' : 'Add products so branches can start ordering.'}
              />
            )
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="hidden md:table-cell">SKU</TableHead>
                  <TableHead className="hidden lg:table-cell">Category</TableHead>
                  <TableHead className="hidden xl:table-cell">Brand</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Price (₱)</TableHead>
                  <TableHead className="hidden text-right md:table-cell">Min. order</TableHead>
                  {isBranch && <TableHead className="w-[1%] text-right">Quantity</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p) => {
                  const inCart = cartQty.get(p.id) ?? 0;
                  const draft = draftQty[p.id] ?? minQty(p);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="max-w-[320px]">
                        <p className="truncate font-medium">{p.name}</p>
                        {p.description && <p className="hidden truncate text-xs text-muted-foreground sm:block">{p.description}</p>}
                        <p className="num text-xs text-muted-foreground sm:hidden">
                          {peso(p.price)} / {p.unit_of_measure} · min. {integer(minQty(p))}
                        </p>
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap font-mono text-xs text-muted-foreground md:table-cell">
                        {p.sku || '—'}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">{p.category || '—'}</TableCell>
                      <TableCell className="hidden text-muted-foreground xl:table-cell">{p.brand || '—'}</TableCell>
                      <TableCell className="num hidden whitespace-nowrap text-right sm:table-cell">
                        {peso(p.price)}
                        <span className="text-muted-foreground"> / {p.unit_of_measure}</span>
                      </TableCell>
                      <TableCell className="num hidden whitespace-nowrap text-right text-muted-foreground md:table-cell" title={p.maximum_order_qty ? `Up to ${integer(p.maximum_order_qty)} per order` : undefined}>
                        {integer(minQty(p))} {p.unit_of_measure}
                      </TableCell>
                      {isBranch && (
                        <TableCell>
                          {inCart > 0 ? (
                            <div className="flex items-center justify-end gap-3">
                              <span className="hidden items-center gap-1 whitespace-nowrap text-xs font-medium text-success sm:inline-flex">
                                <Check className="size-3.5" aria-hidden="true" />
                                In cart
                              </span>
                              <QtyStepper
                                label={`quantity of ${p.name} in cart`}
                                value={inCart}
                                max={p.maximum_order_qty}
                                disabled={busy === p.id}
                                onChange={(n) => updateCartQty(p, n)}
                              />
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-2">
                              <QtyStepper
                                className="hidden sm:inline-flex"
                                label={`quantity of ${p.name}`}
                                value={draft}
                                min={minQty(p)}
                                max={p.maximum_order_qty}
                                disabled={busy === p.id}
                                onChange={(n) => setDraftQty((d) => ({ ...d, [p.id]: n }))}
                              />
                              <Button size="sm" variant="outline" className="sm:w-[104px]" onClick={() => addToCart(p)} disabled={busy === p.id}>
                                {busy === p.id ? 'Adding…' : 'Add to cart'}
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Panel>
      </PageBody>
    </>
  );
};

export default ProductCatalog;
