import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShoppingCart as ShoppingCartIcon, Trash2 } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { QtyStepper } from '@/components/ordering/QtyStepper';
import { OrderTotals, Notice } from '@/components/ordering/OrderTotals';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { CartAPI, CartSummary } from '@/api/cart';
import { queryKeys } from '@/lib/queryClient';
import { integer, peso, plural } from '@/lib/format';

/** Free shipping threshold mirrors CartAPI.getCartSummary (subtotal > ₱5,000). */
const FREE_SHIPPING_OVER = 5000;

const ShoppingCart: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [loadingTimeout, setLoadingTimeout] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // Cart summary (auth handled in the API layer)
  const { data: cartSummary, isLoading, refetch, error, isError } = useQuery<CartSummary>({
    queryKey: queryKeys.cart.summary,
    queryFn: () => CartAPI.getCartSummary(),
    retry: (failureCount, error) => {
      if (error?.message?.includes('Authentication failed') || error?.message?.includes('not authenticated')) {
        return false;
      }
      return failureCount < 1;
    },
    retryDelay: 300,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    throwOnError: false,
    enabled: true,
    refetchOnWindowFocus: false,
    refetchOnMount: true,
    networkMode: 'online',
    structuralSharing: true,
  });

  // Validate cart (min/max order quantities, availability)
  const { data: validation } = useQuery({
    queryKey: queryKeys.cart.validation,
    queryFn: () => CartAPI.validateCart(),
    enabled: !!cartSummary?.items.length,
    retry: 1,
    staleTime: 30 * 1000,
    throwOnError: false,
  });

  useEffect(() => {
    if (isLoading) {
      const timer = setTimeout(() => setLoadingTimeout(true), 5000);
      return () => clearTimeout(timer);
    }
    setLoadingTimeout(false);
  }, [isLoading]);

  // Keep the sidebar cart badge in step with cart changes.
  const refreshBadges = () => queryClient.invalidateQueries({ queryKey: ['shell-badges'] });

  const updateQuantityMutation = useMutation({
    mutationFn: ({ cartItemId, quantity }: { cartItemId: string; quantity: number }) =>
      CartAPI.updateCartItemQuantity(cartItemId, quantity),
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: queryKeys.cart.count });
      refreshBadges();
    },
    onError: (error: any) => {
      const errorMessage = error?.message || '';
      toast({
        title: "Couldn't update the quantity",
        description: errorMessage.includes('not authenticated')
          ? 'Please sign in again to update your cart.'
          : 'Check your connection, then try again.',
        variant: 'destructive',
      });
    },
  });

  const removeItemMutation = useMutation({
    mutationFn: (cartItemId: string) => CartAPI.removeFromCart(cartItemId),
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: queryKeys.cart.count });
      refreshBadges();
      toast({ title: 'Item removed from cart' });
    },
    onError: (error: any) => {
      const errorMessage = error?.message || '';
      toast({
        title: "Couldn't remove the item",
        description: errorMessage.includes('not authenticated')
          ? 'Please sign in again to change your cart.'
          : 'Check your connection, then try again.',
        variant: 'destructive',
      });
    },
  });

  const clearCartMutation = useMutation({
    mutationFn: () => CartAPI.clearCart(),
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: queryKeys.cart.count });
      refreshBadges();
      toast({ title: 'Cart cleared' });
    },
    onError: (error: any) => {
      const errorMessage = error?.message || '';
      toast({
        title: "Couldn't clear the cart",
        description: errorMessage.includes('not authenticated')
          ? 'Please sign in again to change your cart.'
          : 'Check your connection, then try again.',
        variant: 'destructive',
      });
    },
  });

  const handleUpdateQuantity = (cartItemId: string, newQuantity: number) => {
    updateQuantityMutation.mutate({ cartItemId, quantity: newQuantity });
  };

  const handleRemoveItem = (cartItemId: string) => {
    removeItemMutation.mutate(cartItemId);
  };

  const handleCheckout = () => {
    if (!validation?.isValid) {
      toast({
        title: 'Please review your cart first',
        description: 'Some items need a quantity change before checkout.',
        variant: 'destructive',
      });
      return;
    }
    navigate('/checkout');
  };

  const hasItems = !!cartSummary && cartSummary.items.length > 0;
  const isAuthError = !!error?.message?.includes('not authenticated');

  const header = (
    <PageHeader
      title="Cart"
      description="Review quantities before checkout. Orders are reviewed by head office before they are prepared."
      actions={
        hasItems ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)} disabled={clearCartMutation.isPending}>
              {clearCartMutation.isPending ? 'Clearing…' : 'Clear cart'}
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/product-catalog">Continue shopping</Link>
            </Button>
          </>
        ) : undefined
      }
    />
  );

  if (isError || error || (loadingTimeout && isLoading)) {
    return (
      <>
        {header}
        <PageBody>
          <div className="rounded-lg border bg-card shadow-xs">
            {isAuthError ? (
              <EmptyState
                title="Your session has ended"
                description="Please sign in again to see your cart."
                action={{ label: 'Sign in', href: '/login' }}
              />
            ) : (
              <ErrorState title="We couldn't load your cart." onRetry={() => refetch()} />
            )}
          </div>
        </PageBody>
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        {header}
        <PageBody>
          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Items" className="lg:col-span-2">
              <RowsSkeleton rows={4} />
            </Panel>
            <Panel title="Order summary">
              <RowsSkeleton rows={4} />
            </Panel>
          </div>
        </PageBody>
      </>
    );
  }

  if (!hasItems) {
    return (
      <>
        {header}
        <PageBody>
          <div className="rounded-lg border bg-card shadow-xs">
            <EmptyState
              icon={ShoppingCartIcon}
              title="Your cart is empty"
              description="Add supplies from the product catalog, then come back here to check out."
              action={{ label: 'Browse product catalog', href: '/product-catalog' }}
            />
          </div>
        </PageBody>
      </>
    );
  }

  const busy = updateQuantityMutation.isPending || removeItemMutation.isPending;
  const toFreeShipping = FREE_SHIPPING_OVER - cartSummary.subtotal;

  return (
    <>
      {header}
      <PageBody>
        {validation && !validation.isValid && (
          <Notice tone="warning" title="A few items need attention before checkout" items={validation.errors} />
        )}
        {validation && validation.warnings.length > 0 && <Notice items={validation.warnings} />}

        <div className="grid items-start gap-6 lg:grid-cols-3">
          <Panel
            title="Items"
            description={plural(cartSummary.items.length, 'product') + ' · ' + plural(cartSummary.itemCount, 'unit')}
            className="lg:col-span-2"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Unit price (₱)</TableHead>
                  <TableHead className="text-right">Quantity</TableHead>
                  <TableHead className="text-right">Line total (₱)</TableHead>
                  <TableHead className="w-[1%]">
                    <span className="sr-only">Remove</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cartSummary.items.map((item) => {
                  const p = item.products;
                  const belowMin = p.minimum_order_qty && item.quantity < p.minimum_order_qty;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="max-w-[280px]">
                        <p className="truncate font-medium">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          <span className="font-mono">{p.sku}</span>
                          <span className={belowMin ? 'text-warning' : undefined}>
                            {' · '}Min. {integer(p.minimum_order_qty)}
                            {p.maximum_order_qty ? `, max. ${integer(p.maximum_order_qty)}` : ''} {p.unit_of_measure}
                          </span>
                        </p>
                      </TableCell>
                      <TableCell className="num hidden whitespace-nowrap text-right sm:table-cell">
                        {peso(p.price)}
                        <span className="text-muted-foreground"> / {p.unit_of_measure}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <QtyStepper
                          label={`quantity of ${p.name}`}
                          value={item.quantity}
                          min={1}
                          max={p.maximum_order_qty}
                          disabled={busy}
                          onChange={(n) => handleUpdateQuantity(item.id, n)}
                        />
                      </TableCell>
                      <TableCell className="num whitespace-nowrap text-right font-medium">{peso(item.quantity * p.price)}</TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-muted-foreground hover:text-destructive"
                          onClick={() => handleRemoveItem(item.id)}
                          disabled={busy}
                          aria-label={`Remove ${p.name}`}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Panel>

          <Panel title="Order summary" className="lg:sticky lg:top-20">
            <div className="space-y-4 p-4">
              <OrderTotals
                subtotal={cartSummary.subtotal}
                shipping={cartSummary.shippingCost}
                vat={cartSummary.taxAmount}
                total={cartSummary.total}
              />
              {toFreeShipping > 0 && (
                <p className="text-xs text-muted-foreground">
                  Shipping is free on orders over {peso(FREE_SHIPPING_OVER)}. Add <span className="num">{peso(toFreeShipping)}</span> more to qualify.
                </p>
              )}
              <Button className="w-full" onClick={handleCheckout} disabled={!validation?.isValid}>
                Proceed to checkout
              </Button>
              {validation && !validation.isValid && (
                <p className="text-xs text-muted-foreground">Adjust the items noted above to continue.</p>
              )}
            </div>
          </Panel>
        </div>
      </PageBody>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear your cart?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes all {plural(cartSummary.items.length, 'product')} from your cart. Nothing has been ordered yet.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep items</AlertDialogCancel>
            <AlertDialogAction onClick={() => clearCartMutation.mutate()}>Clear cart</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ShoppingCart;
