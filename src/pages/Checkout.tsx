import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { PageHeader, PageBody } from '@/components/app-shell/AppShell';
import { Panel, EmptyState, ErrorState, RowsSkeleton } from '@/components/app-shell/primitives';
import { OrderTotals, Notice } from '@/components/ordering/OrderTotals';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/lib/supabase';
import { CartAPI, CartSummary } from '@/api/cart';
import { queryKeys } from '@/lib/queryClient';
import { PaymentMethodsAPI } from '@/api/paymentMethods';
import { AddressesAPI } from '@/api/addresses';
import { OrdersAPI } from '@/api/ordersNew';
import { integer, peso } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Checkout. Placing an order creates it as "Awaiting approval" — head office reviews
 * every branch order before it is prepared. Nothing here auto-approves.
 * NOTE: order-creation logic below was verified end-to-end; change presentation only.
 */

/** One selectable option (address or payment method) rendered as a bordered radio row. */
const ChoiceList: React.FC<{
  name: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; title: string; subtitle?: string; isDefault?: boolean }[];
  empty: { text: string; href: string; action: string };
}> = ({ name, value, onChange, options, empty }) =>
  options.length === 0 ? (
    <div className="flex items-center justify-between gap-4 px-4 py-4 text-sm">
      <p className="text-muted-foreground">{empty.text}</p>
      <Button asChild size="sm" variant="outline">
        <Link to={empty.href}>{empty.action}</Link>
      </Button>
    </div>
  ) : (
    <RadioGroup value={value} onValueChange={onChange} className="gap-2 p-4" aria-label={name}>
      {options.map((o) => {
        const id = `${name}-${o.id}`;
        return (
          <Label
            key={o.id}
            htmlFor={id}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 font-normal transition-colors hover:border-border-strong',
              value === o.id && 'border-primary bg-primary/[0.03] ring-1 ring-primary'
            )}
          >
            <RadioGroupItem value={o.id} id={id} className="mt-0.5" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{o.title}</span>
              {o.subtitle && <span className="block truncate text-xs text-muted-foreground">{o.subtitle}</span>}
            </span>
            {o.isDefault && <Badge variant="neutral">Default</Badge>}
          </Label>
        );
      })}
    </RadioGroup>
  );

const Checkout: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // State management
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('');
  const [selectedBillingAddress, setSelectedBillingAddress] = useState<string>('');
  const [selectedShippingAddress, setSelectedShippingAddress] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Fetch cart summary with error handling and timeout
  const { data: cartSummary, isLoading: cartLoading, error: cartError } = useQuery<CartSummary>({
    queryKey: queryKeys.cart.summary,
    queryFn: () => CartAPI.getCartSummary(),
    retry: 2, // Only retry twice
    retryDelay: 1000, // 1 second delay
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 5 * 60 * 1000, // 5 minutes
  });

  // Validate cart with proper error handling
  const { data: validation, error: validationError } = useQuery({
    queryKey: queryKeys.cart.validation,
    queryFn: () => CartAPI.validateCart(),
    enabled: !!cartSummary?.items.length,
    retry: 1, // Only retry once for validation
    staleTime: 30 * 1000, // 30 seconds
  });

  // Fetch payment methods
  const { data: paymentMethods = [] } = useQuery({
    queryKey: ['payment-methods'],
    queryFn: PaymentMethodsAPI.getPaymentMethods,
  });

  // Fetch addresses
  const { data: billingAddresses = [] } = useQuery({
    queryKey: ['billing-addresses'],
    queryFn: () => AddressesAPI.getAddresses('billing'),
  });

  const { data: shippingAddresses = [] } = useQuery({
    queryKey: ['shipping-addresses'],
    queryFn: () => AddressesAPI.getAddresses('shipping'),
  });

  // Get default payment method and addresses
  const { data: defaultPaymentMethod } = useQuery({
    queryKey: ['default-payment-method'],
    queryFn: PaymentMethodsAPI.getDefaultPaymentMethod,
  });

  const { data: defaultBillingAddress } = useQuery({
    queryKey: ['default-billing-address'],
    queryFn: () => AddressesAPI.getDefaultAddress('billing'),
  });

  const { data: defaultShippingAddress } = useQuery({
    queryKey: ['default-shipping-address'],
    queryFn: () => AddressesAPI.getDefaultAddress('shipping'),
  });

  // Set defaults when data loads
  useEffect(() => {
    if (defaultPaymentMethod && !selectedPaymentMethod) {
      setSelectedPaymentMethod(defaultPaymentMethod.id);
    }
  }, [defaultPaymentMethod, selectedPaymentMethod]);

  useEffect(() => {
    if (defaultBillingAddress && !selectedBillingAddress) {
      setSelectedBillingAddress(defaultBillingAddress.id);
    }
  }, [defaultBillingAddress, selectedBillingAddress]);

  useEffect(() => {
    if (defaultShippingAddress && !selectedShippingAddress) {
      setSelectedShippingAddress(defaultShippingAddress.id);
    }
  }, [defaultShippingAddress, selectedShippingAddress]);

  // Create order mutation
  const createOrderMutation = useMutation({
    mutationFn: async () => {
      if (!cartSummary || !selectedPaymentMethod || !selectedBillingAddress || !selectedShippingAddress) {
        throw new Error('Missing required checkout information');
      }

      // Orders are placed for the franchisee's primary branch (or their only/first
      // branch). Branch records are created by head office, never on the fly here.
      const { data: userProfile } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', (await supabase.auth.getUser()).data.user?.id)
        .single();

      const { data: ownedLocations } = await supabase
        .from('franchise_locations')
        .select('id')
        .eq('franchisee_id', userProfile?.id)
        .order('created_at', { ascending: true });

      const primaryLocationId = userProfile?.metadata?.primary_location_id;
      const franchiseLocation =
        ownedLocations?.find(loc => loc.id === primaryLocationId) ?? ownedLocations?.[0];

      if (!franchiseLocation) {
        throw new Error('No branch is linked to your account yet. Please contact head office.');
      }

      const franchiseLocationId = franchiseLocation?.id;

      const orderData = {
        franchise_location_id: franchiseLocationId,
        items: cartSummary.items.map(item => ({
          product_id: item.product_id,
          quantity: item.quantity,
          unit_price: item.products.price,
        })),
        payment_method_id: selectedPaymentMethod,
        billing_address_id: selectedBillingAddress,
        shipping_address_id: selectedShippingAddress,
        order_notes: orderNotes || undefined,
      };

      return OrdersAPI.createOrder(orderData);
    },
    onSuccess: (order) => {
      // Clear cart after successful order
      CartAPI.clearCart();
      queryClient.invalidateQueries({ queryKey: ['cart-summary'] });
      queryClient.invalidateQueries({ queryKey: ['cart-count'] });
      
      toast({
        title: "Order sent to head office",
        description: `Order ${order.order_number} is awaiting approval. We'll notify you once it's reviewed.`,
      });

      // Navigate to order confirmation
      navigate(`/order-confirmation/${order.id}`);
    },
    onError: (error) => {
      console.error('Error creating order:', error);
      toast({
        title: "Your order wasn't placed",
        description: "Check your connection, then try again. Your cart is unchanged.",
        variant: "destructive",
      });
    },
  });

  const handlePlaceOrder = async () => {
    if (!validation?.isValid) {
      toast({
        title: "Please review your cart first",
        description: "Some items need a quantity change before you can order.",
        variant: "destructive",
      });
      return;
    }

    if (!selectedPaymentMethod) {
      toast({
        title: "Payment method required",
        description: "Choose how this order will be paid.",
        variant: "destructive",
      });
      return;
    }

    if (!selectedBillingAddress) {
      toast({
        title: "Billing address required",
        description: "Choose a billing address.",
        variant: "destructive",
      });
      return;
    }

    if (!selectedShippingAddress) {
      toast({
        title: "Shipping address required",
        description: "Choose where the order should be delivered.",
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);
    try {
      await createOrderMutation.mutateAsync();
    } finally {
      setIsProcessing(false);
    }
  };

  const busy = isProcessing || createOrderMutation.isPending;

  const header = (
    <PageHeader
      title="Checkout"
      description="Confirm delivery and payment details. Head office reviews every order before it is prepared."
      actions={
        <Button asChild variant="outline" size="sm">
          <Link to="/cart">Back to cart</Link>
        </Button>
      }
    />
  );

  if (cartLoading) {
    return (
      <>
        {header}
        <PageBody>
          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Delivery and payment" className="lg:col-span-2">
              <RowsSkeleton rows={5} />
            </Panel>
            <Panel title="Order summary">
              <RowsSkeleton rows={4} />
            </Panel>
          </div>
        </PageBody>
      </>
    );
  }

  if (cartError) {
    return (
      <>
        {header}
        <PageBody>
          <div className="rounded-lg border bg-card shadow-xs">
            <ErrorState title="We couldn't load your cart for checkout." onRetry={() => window.location.reload()} />
          </div>
        </PageBody>
      </>
    );
  }

  if (!cartSummary || cartSummary.items.length === 0) {
    return (
      <>
        {header}
        <PageBody>
          <div className="rounded-lg border bg-card shadow-xs">
            <EmptyState
              icon={Package}
              title="Your cart is empty"
              description="Add supplies from the product catalog before checking out."
              action={{ label: 'Browse product catalog', href: '/product-catalog' }}
            />
          </div>
        </PageBody>
      </>
    );
  }

  const addressOptions = (list: typeof shippingAddresses) =>
    list.map((a) => {
      const d = AddressesAPI.formatAddressDisplay(a);
      return { id: a.id, title: d.title, subtitle: d.fullAddress || d.subtitle, isDefault: a.is_default };
    });

  return (
    <>
      {header}
      <PageBody>
        {validation && !validation.isValid && (
          <Notice tone="warning" title="A few items need attention before you can order" items={validation.errors}>
            <Link to="/cart" className="font-medium text-foreground underline underline-offset-2">
              Review cart
            </Link>
          </Notice>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <Panel title="Delivery address" description="Where the supplies should be delivered.">
              <ChoiceList
                name="shipping"
                value={selectedShippingAddress}
                onChange={setSelectedShippingAddress}
                options={addressOptions(shippingAddresses)}
                empty={{ text: 'No delivery address saved yet.', href: '/addresses', action: 'Add address' }}
              />
            </Panel>

            <Panel title="Billing address" description="Used for this order's billing.">
              <ChoiceList
                name="billing"
                value={selectedBillingAddress}
                onChange={setSelectedBillingAddress}
                options={addressOptions(billingAddresses)}
                empty={{ text: 'No billing address saved yet.', href: '/addresses', action: 'Add address' }}
              />
            </Panel>

            <Panel title="Payment method" description="How this order will be paid.">
              <ChoiceList
                name="payment"
                value={selectedPaymentMethod}
                onChange={setSelectedPaymentMethod}
                options={paymentMethods.map((m) => {
                  const d = PaymentMethodsAPI.getPaymentMethodDisplay(m);
                  return { id: m.id, title: d.title, subtitle: d.subtitle, isDefault: m.is_default };
                })}
                empty={{ text: 'No payment method saved yet.', href: '/payment-methods', action: 'Add payment method' }}
              />
            </Panel>

            <Panel title="Notes for head office" description="Optional — delivery instructions or anything the team should know.">
              <div className="p-4">
                <Label htmlFor="order-notes" className="sr-only">
                  Notes for head office
                </Label>
                <Textarea
                  id="order-notes"
                  placeholder="e.g. Please deliver before 10 AM; the back entrance is on Rizal St."
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </Panel>
          </div>

          <Panel title="Order summary" description={`${integer(cartSummary.itemCount)} units`} className="lg:sticky lg:top-20">
            <ul className="divide-y border-b">
              {cartSummary.items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{item.products.name}</p>
                    <p className="num text-xs text-muted-foreground">
                      {integer(item.quantity)} × {peso(item.products.price)}
                    </p>
                  </div>
                  <span className="num whitespace-nowrap">{peso(item.quantity * item.products.price)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-4 p-4">
              <OrderTotals
                subtotal={cartSummary.subtotal}
                shipping={cartSummary.shippingCost}
                vat={cartSummary.taxAmount}
                total={cartSummary.total}
              />
              <Button className="w-full" onClick={handlePlaceOrder} disabled={!validation?.isValid || busy}>
                {busy ? 'Placing order…' : 'Place order'}
              </Button>
              <p className="text-xs text-muted-foreground">
                Your order goes to head office as <span className="font-medium text-foreground">Awaiting approval</span>. You'll get a notification once it's reviewed.
              </p>
            </div>
          </Panel>
        </div>
      </PageBody>
    </>
  );
};

export default Checkout;
