import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Minus,
  Plus,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { INDIAN_STATES } from '../constants';
import {
  CartItem,
  Coupon,
  Order,
  PaymentMethod,
  Product,
  SavedAddress,
  StorePublicConfig,
  StoreSiteTexts,
  UserProfile,
} from '../types';
import {
  buildWhatsAppOrderUrl,
  calculateCartTotals,
  evaluateCouponForItems,
  formatINR,
  generateOrderNumber,
  isValidIndianPhone,
  isValidIndianPincode,
  normalizePhoneDigits,
} from '../utils/commerce';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import {
  getCartItemKey,
  getVariantAvailableStock,
  isLightSwatchHex,
  suggestColorHex,
  validateCartAgainstStock,
} from '../utils/inventory';
import { getRazorpayGatewayStatus } from '../utils/payment';
import {
  createCustomerOrder,
  fetchSavedAddresses,
  lookupCoupon,
  upsertUserProfile,
} from '../services/store';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  products?: Product[];
  directItem?: CartItem | null;
  initialStep?: 'bag' | 'checkout';
  storeConfig: StorePublicConfig;
  siteTexts: StoreSiteTexts;
  user: User | null;
  isAdmin: boolean;
  profile: UserProfile | null;
  maintenanceActive?: boolean;
  maintenanceCountdown?: string;
  onClose: () => void;
  onUpdateQty: (productId: string, size: string, delta: number, color?: string) => void;
  onRemoveItem: (productId: string, size: string, color?: string) => void;
  onClearCart: () => void;
  onOpenAdmin: () => void;
  onOpenLogin?: () => void;
  onSignOut: () => Promise<void>;
  onSignInGoogle: () => Promise<{ ok: boolean; cancelled?: boolean; error?: string; code?: string }>;
  onProfileSaved: (updated: UserProfile) => void;
  onOrderPlaced: (order: Order) => void;
  onViewOrders: () => void;
}

type DrawerStep = 'bag' | 'checkout' | 'review' | 'confirmed';

export function CartDrawer({
  open,
  items,
  products = [],
  directItem = null,
  initialStep = 'bag',
  storeConfig,
  siteTexts,
  user,
  isAdmin,
  profile,
  maintenanceActive = false,
  maintenanceCountdown = '',
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOpenAdmin,
  onOpenLogin,
  onSignOut,
  onSignInGoogle,
  onProfileSaved,
  onOrderPlaced,
  onViewOrders,
}: CartDrawerProps) {
  const [step, setStep] = useState<DrawerStep>(directItem ? 'checkout' : initialStep);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMsg, setCouponMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  // Checkout form fields
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [houseBuilding, setHouseBuilding] = useState('');
  const [streetLocality, setStreetLocality] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');
  const [country, setCountry] = useState('India');
  const [billingAddress, setBillingAddress] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTermsDetail, setShowTermsDetail] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [formError, setFormError] = useState('');
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const activeItems = directItem ? [directItem] : items;
  const directKey = directItem
    ? `direct:${directItem.productId}:${directItem.size}:${directItem.color || ''}`
    : 'bag';
  const prevTargetRef = useRef<string>(directKey);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stockIssues = products.length > 0 ? validateCartAgainstStock(activeItems, products) : [];
  void getRazorpayGatewayStatus;
  const codEnabled = storeConfig.codEnabled !== false;

  useEffect(() => {
    if (open) {
      setFormError('');
      setAuthError('');
      const targetChanged = prevTargetRef.current !== directKey;
      if (targetChanged) {
        prevTargetRef.current = directKey;
        setAppliedCoupon(null);
        setCouponInput('');
        setCouponMsg(null);
      }
      if (directItem) {
        setStep('checkout');
      } else if (targetChanged) {
        setStep(initialStep);
      } else if (step === 'confirmed' && items.length > 0) {
        setStep(initialStep);
      } else if (initialStep === 'checkout' && step === 'bag') {
        setStep('checkout');
      }
    }
    // Intentionally reset step when drawer opens or direct buy target changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, directKey, initialStep]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [step]);

  useEffect(() => {
    if (user) {
      setFullName((v) => v || profile?.displayName || user.displayName || '');
      setPhone((v) => v || profile?.phone || '');
      setHouseBuilding((v) => {
        if (v) return v;
        if (profile?.address) {
          const parts = profile.address.split(',').map((s) => s.trim());
          return parts[0] || '';
        }
        return '';
      });
      setStreetLocality((v) => {
        if (v) return v;
        if (profile?.address) {
          const parts = profile.address.split(',').map((s) => s.trim());
          return parts.slice(1).join(', ') || '';
        }
        return '';
      });
      setCity((v) => v || profile?.city || '');
      setStateName((v) => profile?.state || v || 'Maharashtra');
      setPincode((v) => v || profile?.pincode || '');
      setTermsAccepted((v) => v || Boolean(profile?.termsAccepted));
      if (open) {
        fetchSavedAddresses(user.uid).then((list) => setSavedAddresses(list));
      }
    }
  }, [user, profile, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const totals = calculateCartTotals(
    activeItems,
    appliedCoupon,
    storeConfig.shippingFee,
    storeConfig.freeShippingThreshold
  );

  const handleApplyCoupon = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCheckingCoupon(true);
    setCouponMsg(null);
    try {
      const found = await lookupCoupon(code);
      if (!found || !found.active) {
        setAppliedCoupon(null);
        setCouponMsg({ kind: 'err', text: 'Invalid or inactive coupon code.' });
        return;
      }
      const check = evaluateCouponForItems(activeItems, found);
      if (!check.valid) {
        setAppliedCoupon(null);
        setCouponMsg({
          kind: 'err',
          text: check.reason || 'This coupon cannot be applied to your order.',
        });
      } else {
        setAppliedCoupon(found);
        const scopeLabel =
          Array.isArray(found.productIds) && found.productIds.length > 0
            ? ' on eligible item(s)'
            : '';
        setCouponMsg({
          kind: 'ok',
          text: `${found.code} applied (${
            found.type === 'percent' ? `${found.value}% off` : `${formatINR(found.value)} off`
          }${scopeLabel}, saving ${formatINR(check.discount)}).`,
        });
      }
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponMsg(null);
  };

  const couponEval = appliedCoupon ? evaluateCouponForItems(activeItems, appliedCoupon) : null;
  const totalSavings = totals.savingsFromMrp + totals.discount;

  const validateCheckoutForm = (): string | null => {
    if (user && isAdmin) {
      return 'Admin emails can only be used in the Partner Admin panel, not for customer orders.';
    }
    if (!codEnabled) {
      return 'Cash on Delivery is currently paused. Please check back soon.';
    }
    if (stockIssues.length > 0) {
      return stockIssues[0].message;
    }
    const combinedAddress = [houseBuilding.trim(), streetLocality.trim()].filter(Boolean).join(', ');
    if (fullName.trim().length < 2) {
      return 'Please enter your full name.';
    }
    if (!isValidIndianPhone(phone)) {
      return 'Please enter a valid 10-digit Indian mobile number.';
    }
    if (combinedAddress.length < 6) {
      return 'Please enter your house/building and street/locality details.';
    }
    if (city.trim().length < 2) {
      return 'Please enter your city.';
    }
    if (!isValidIndianPincode(pincode)) {
      return 'Please enter a valid 6-digit Indian PIN code.';
    }
    if (!profile?.termsAccepted && !termsAccepted) {
      return 'Please tick the privacy terms checkbox confirming your delivery details are correct.';
    }
    return null;
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateCheckoutForm();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    setStep('review');
  };

  const handlePlaceOrder = async () => {
    if (placing) return;
    if (maintenanceActive) {
      setFormError('Site is currently in maintenance. Orders will resume shortly.');
      return;
    }
    const err = validateCheckoutForm();
    if (err) {
      setFormError(err);
      setStep('checkout');
      return;
    }
    setFormError('');
    const combinedAddress = [houseBuilding.trim(), streetLocality.trim()].filter(Boolean).join(', ');

    const isGuest = !user || !user.emailVerified;
    setPlacing(true);
    const orderNumber = generateOrderNumber();
    const idempotencyKey = `idem_${isGuest ? 'guest' : user.uid.slice(0, 8)}_${Date.now()}`;
    const cleanPhone = normalizePhoneDigits(phone);
    const orderItems = activeItems.map((i) => ({
      productId: i.productId,
      ...(i.productCode ? { productCode: i.productCode } : {}),
      sku: i.sku,
      name: i.name,
      size: i.size,
      color: i.color || 'Standard',
      colorHex: i.colorHex || suggestColorHex(i.color || 'Standard'),
      variantId: i.variantId,
      price: i.price,
      quantity: i.quantity,
      imageUrl: i.imageUrl,
      ...(i.uploadedByAdminId ? { uploadedByAdminId: i.uploadedByAdminId } : {}),
      ...(i.uploadedByName ? { uploadedByName: i.uploadedByName } : {}),
      ...(i.uploadedByPhone ? { uploadedByPhone: i.uploadedByPhone } : {}),
    }));

    try {
      const result = await createCustomerOrder({
        orderNumber,
        userId: isGuest ? 'guest' : user.uid,
        isGuestOrder: isGuest,
        customerEmail: isGuest ? '' : user.email || '',
        customerName: fullName.trim(),
        phone: cleanPhone,
        address: combinedAddress,
        houseBuilding: houseBuilding.trim(),
        streetLocality: streetLocality.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        country: country.trim() || 'India',
        billingAddress: billingAddress.trim() || undefined,
        items: orderItems,
        subtotal: totals.subtotal,
        shippingFee: totals.shippingFee,
        discount: totals.discount,
        couponCode: appliedCoupon?.code,
        total: totals.total,
        paymentMethod: 'COD',
        idempotencyKey,
        termsAccepted: true,
      });

      if (!isGuest && user) {
        try {
          await upsertUserProfile(user, {
            displayName: fullName.trim(),
            phone: cleanPhone,
            address: combinedAddress,
            city: city.trim(),
            state: stateName,
            pincode: pincode.trim(),
            termsAccepted: true,
          });
          onProfileSaved({
            userId: user.uid,
            email: user.email || '',
            displayName: fullName.trim(),
            phone: cleanPhone,
            address: combinedAddress,
            city: city.trim(),
            state: stateName,
            pincode: pincode.trim(),
            termsAccepted: true,
            termsAcceptedAt: profile?.termsAcceptedAt || new Date(),
            createdAt: profile?.createdAt,
          });
        } catch {
          // Non-fatal: order already succeeded
        }
      } else {
        try {
          const raw = localStorage.getItem('f612_guest_orders_v1');
          const list: Array<{ orderNumber: string; phone: string; total: number; createdAt: string }> = raw
            ? JSON.parse(raw)
            : [];
          list.unshift({
            orderNumber,
            phone: cleanPhone,
            total: result.total,
            createdAt: new Date().toISOString(),
          });
          localStorage.setItem('f612_guest_orders_v1', JSON.stringify(list.slice(0, 10)));
        } catch {
          // ignore storage errors
        }
      }

      const created: Order = {
        id: result.orderId,
        orderNumber,
        trackingId: result.trackingId,
        userId: isGuest ? 'guest' : user.uid,
        isGuestOrder: isGuest,
        customerEmail: isGuest ? '' : user.email || '',
        customerName: fullName.trim(),
        phone: cleanPhone,
        address: combinedAddress,
        houseBuilding: houseBuilding.trim(),
        streetLocality: streetLocality.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        country: country.trim() || 'India',
        items: orderItems,
        ...(result.assignedAdmins.length > 0 ? { assignedAdmins: result.assignedAdmins } : {}),
        subtotal: result.subtotal,
        shippingFee: result.shippingFee,
        discount: result.discount,
        couponCode: appliedCoupon?.code,
        total: result.total,
        paymentMethod: 'COD',
        paymentStatus: 'cod_pending',
        status: 'placed',
        stockReserved: result.stockReserved,
        stockDeducted: false,
        termsAccepted: true,
      };

      setConfirmedOrder(created);
      onOrderPlaced(created);
      if (!directItem) {
        onClearCart();
      }
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponMsg(null);
      setStep('confirmed');
    } catch (err) {
      setFormError(
        err instanceof Error &&
          (err.message.includes('stock') ||
            err.message.includes('sold out') ||
            err.message.includes('unavailable') ||
            err.message.includes('Coupon') ||
            err.message.includes('expired') ||
            err.message.includes('usage limit'))
          ? err.message
          : 'Could not place your order. Please verify your details and try again.'
      );
    } finally {
      setPlacing(false);
    }
  };

  const couponControl = (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Tag className="w-3.5 h-3.5 text-[#5C564E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyCoupon();
              }
            }}
            placeholder="Enter coupon code"
            aria-label="Coupon code"
            className="w-full pl-8 pr-3 py-2 bg-white border border-[#E6E2DA] text-xs uppercase text-[#111111] focus:outline-none focus:border-[#111111]"
          />
        </div>
        <button
          type="button"
          onClick={handleApplyCoupon}
          disabled={checkingCoupon || !couponInput.trim()}
          className="px-4 py-2 bg-white border border-[#111111] text-xs font-semibold text-[#111111] hover:bg-black hover:text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          {checkingCoupon ? '...' : 'Apply'}
        </button>
      </div>
      {appliedCoupon && (
        <div className="flex items-center justify-between gap-2 bg-[#2D6A4F]/8 border border-[#2D6A4F]/25 px-2.5 py-1.5 text-xs">
          <span className="font-semibold text-[#2D6A4F]">
            Coupon {appliedCoupon.code} applied
          </span>
          <button
            type="button"
            onClick={handleRemoveCoupon}
            className="inline-flex items-center gap-0.5 text-[#5C564E] hover:text-[#9E2A2B] text-[11px] font-medium cursor-pointer"
            aria-label="Remove coupon"
          >
            <X className="w-3 h-3" />
            <span>Remove</span>
          </button>
        </div>
      )}
      {appliedCoupon && couponEval && !couponEval.valid ? (
        <p className="text-xs text-[#9E2A2B]">{couponEval.reason}</p>
      ) : couponMsg && (!appliedCoupon || couponMsg.kind === 'err') ? (
        <p
          className={`text-xs ${
            couponMsg.kind === 'ok' ? 'text-[#2D6A4F]' : 'text-[#9E2A2B]'
          }`}
        >
          {couponMsg.text}
        </p>
      ) : couponMsg && couponMsg.kind === 'ok' ? (
        <p className="text-xs text-[#2D6A4F]">{couponMsg.text}</p>
      ) : null}
    </div>
  );

  const priceBreakdown = (
    <dl className="space-y-1.5 text-sm tabular-nums">
      {totals.savingsFromMrp > 0 && (
        <div className="flex justify-between text-[#5C564E]">
          <dt>Total MRP ({totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'})</dt>
          <dd className="line-through">{formatINR(totals.mrpTotal)}</dd>
        </div>
      )}
      <div className="flex justify-between text-[#5C564E]">
        <dt>
          {totals.savingsFromMrp > 0
            ? 'Item Price'
            : `Subtotal (${totals.itemCount} ${totals.itemCount === 1 ? 'item' : 'items'})`}
        </dt>
        <dd className="text-[#111111]">{formatINR(totals.subtotal)}</dd>
      </div>
      {totals.savingsFromMrp > 0 && (
        <div className="flex justify-between text-[#2D6A4F]">
          <dt>Product Discount</dt>
          <dd>-{formatINR(totals.savingsFromMrp)}</dd>
        </div>
      )}
      {totals.discount > 0 && (
        <div className="flex justify-between text-[#2D6A4F] font-medium">
          <dt>Coupon Discount ({appliedCoupon?.code})</dt>
          <dd>-{formatINR(totals.discount)}</dd>
        </div>
      )}
      <div className="flex justify-between text-[#5C564E]">
        <dt>Delivery Charges</dt>
        <dd className={totals.shippingFee === 0 ? 'text-[#2D6A4F] font-medium' : ''}>
          {totals.shippingFee === 0 ? 'Free' : formatINR(totals.shippingFee)}
        </dd>
      </div>
      <div className="flex justify-between text-base font-semibold text-[#111111] pt-2 border-t border-[#E6E2DA]">
        <dt>Total Payable</dt>
        <dd>{formatINR(totals.total)}</dd>
      </div>
      {totalSavings > 0 && (
        <p className="text-xs font-medium text-[#2D6A4F] pt-0.5">
          You save {formatINR(totalSavings)} on this order.
        </p>
      )}
    </dl>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-drawer-in w-full max-w-md bg-[#FAF9F6] h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 bg-black text-white flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' && !directItem && (
              <button
                type="button"
                onClick={() => setStep('bag')}
                className="p-1 -ml-1 text-white/80 hover:text-[#DFBE6F] cursor-pointer"
                aria-label="Back to shopping bag"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            {step === 'review' && (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="p-1 -ml-1 text-white/80 hover:text-[#DFBE6F] cursor-pointer"
                aria-label="Back to delivery details"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display text-xl font-semibold tracking-wide">
              {step === 'bag'
                ? `Shopping Bag (${totals.itemCount})`
                : step === 'checkout'
                ? directItem
                  ? 'Direct Buy Checkout'
                  : 'Secure Checkout'
                : step === 'review'
                ? 'Review & Confirm Order'
                : 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-[#DFBE6F] cursor-pointer"
            aria-label="Close shopping bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step 1: Bag */}
        {step === 'bag' && (
          <>
            {items.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <ShoppingBag className="w-10 h-10 text-[#C9A24B] mb-3" />
                <h3 className="font-display text-2xl text-[#111111] mb-1">
                  Your bag is empty
                </h3>
                <p className="text-sm text-[#5C564E] mb-6 max-w-xs">
                  Explore curated kurtas, sarees, lehengas, and festive sets from Fashion 612.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 bg-black text-white text-sm font-medium hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            ) : (
              <>
                {totals.freeShippingRemaining > 0 ? (
                  <div className="px-5 py-2.5 bg-[#F3F1EC] border-b border-[#E6E2DA] text-xs text-[#5C564E] tabular-nums">
                    Add <span className="font-semibold text-[#111111]">{formatINR(totals.freeShippingRemaining)}</span> more for complimentary pan-India shipping.
                  </div>
                ) : (
                  <div className="px-5 py-2.5 bg-[#F3F1EC] border-b border-[#E6E2DA] text-xs text-[#2D6A4F] font-medium">
                    Your order qualifies for complimentary pan-India shipping.
                  </div>
                )}

                {stockIssues.length > 0 && (
                  <div className="px-5 py-2.5 bg-[#9E2A2B]/10 border-b border-[#9E2A2B]/25 text-xs text-[#9E2A2B] font-medium">
                    {stockIssues[0].message}
                  </div>
                )}

                <ul className="flex-1 overflow-y-auto px-5 divide-y divide-[#E6E2DA]">
                  {items.map((item) => {
                    const liveProd = products.find((p) => p.id === item.productId);
                    const avail = liveProd
                      ? getVariantAvailableStock(liveProd, item.size, item.color)
                      : 99;
                    const atMax = item.quantity >= avail;
                    return (
                      <li
                        key={getCartItemKey(item)}
                        className="py-4 flex gap-3.5"
                      >
                        <img
                          src={optimizeCloudinaryUrl(item.imageUrl, { width: 200 })}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-24 object-cover object-top bg-[#F3F1EC] shrink-0"
                        />
                        <div className="flex-1 min-w-0 flex flex-col">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-medium text-[#111111] leading-snug line-clamp-2">
                              {item.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.productId, item.size, item.color)}
                              className="p-1 text-[#5C564E] hover:text-[#9E2A2B] cursor-pointer shrink-0"
                              aria-label={`Remove ${item.name} size ${item.size}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="text-xs text-[#5C564E] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            {item.color && item.color !== 'Standard' && (
                              <span className="inline-flex items-center gap-1 text-[#111111] font-medium">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                                    isLightSwatchHex(item.colorHex || suggestColorHex(item.color))
                                      ? 'border-[#BDB5A8]'
                                      : 'border-black/15'
                                  }`}
                                  style={{ backgroundColor: item.colorHex || suggestColorHex(item.color) }}
                                  aria-hidden="true"
                                />
                                <span>Colour: {item.color}</span>
                              </span>
                            )}
                            <span>Size: {item.size}</span>
                          </p>
                          {avail <= 0 ? (
                            <p className="text-[11px] text-[#9E2A2B] font-medium mt-0.5">Out of stock</p>
                          ) : avail <= 5 ? (
                            <p className="text-[11px] text-[#A68232] mt-0.5">Only {avail} available</p>
                          ) : null}
                          <div className="mt-auto pt-2 flex items-center justify-between">
                            <div className="flex items-center border border-[#E6E2DA] bg-white">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.productId, item.size, -1, item.color)}
                                className="w-8 h-8 flex items-center justify-center text-[#111111] hover:bg-[#F3F1EC] cursor-pointer"
                                aria-label={`Decrease quantity of ${item.name}`}
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-8 text-center text-xs font-semibold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={atMax}
                                onClick={() => onUpdateQty(item.productId, item.size, 1, item.color)}
                                className="w-8 h-8 flex items-center justify-center text-[#111111] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-35"
                                aria-label={`Increase quantity of ${item.name}`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <span className="text-sm font-semibold text-[#111111] tabular-nums">
                              {formatINR(item.price * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {/* Coupon + Totals */}
                <div className="border-t border-[#E6E2DA] bg-white p-5 space-y-4">
                  {couponControl}
                  {priceBreakdown}

                  {maintenanceActive && (
                    <div className="px-3 py-2 bg-[#FFF9ED] border border-[#C9A24B] text-xs text-[#4A3B14] flex items-center justify-between gap-2">
                      <span>Site in maintenance — checkout paused.</span>
                      {maintenanceCountdown && (
                        <span className="font-mono font-bold text-black tabular-nums">
                          {maintenanceCountdown}
                        </span>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={maintenanceActive}
                    onClick={() => setStep('checkout')}
                    className={`w-full py-3.5 text-sm font-semibold transition-colors ${
                      maintenanceActive
                        ? 'bg-[#E6E2DA] text-[#5C564E] cursor-not-allowed'
                        : 'bg-black text-white hover:bg-[#C9A24B] hover:text-black cursor-pointer'
                    }`}
                  >
                    {maintenanceActive
                      ? 'Checkout Paused (Maintenance)'
                      : `Proceed to Checkout · ${formatINR(totals.total)}`}
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* Step 2: Guest COD Checkout or Signed-in Checkout (no sign-in wall!) */}
        {step === 'checkout' && (
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
            {user && isAdmin ? (
              <div className="bg-white border border-[#E6E2DA] p-5 text-center space-y-4">
                <div className="w-11 h-11 mx-auto bg-black text-[#DFBE6F] flex items-center justify-center">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-2xl text-[#111111] mb-1">
                    Admin Email Cannot Order
                  </h3>
                  <p className="text-xs text-[#5C564E] leading-relaxed">
                    <strong>{user.email}</strong> is registered as a Fashion 612 Admin email. Please sign out and sign in with a separate customer account or place a guest order.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="w-full py-3 bg-black text-white text-sm font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                >
                  Open Partner Admin
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full py-2.5 border border-[#E6E2DA] bg-[#FAF9F6] text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
                >
                  Sign Out &amp; Continue as Customer
                </button>
              </div>
            ) : (
              <form id="checkout-form" onSubmit={handleProceedToReview} className="space-y-4">
                {!user && (
                  <div className="bg-white border border-[#E6E2DA] p-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#111111]">Guest Checkout (COD)</p>
                      <p className="text-[11px] text-[#5C564E]">
                        No account needed — just enter your delivery details below.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={async () => {
                        if (onOpenLogin) {
                          onClose();
                          onOpenLogin();
                          return;
                        }
                        if (signingIn) return;
                        setAuthError('');
                        setSigningIn(true);
                        try {
                          const res = await onSignInGoogle();
                          if (!res.ok && res.error) setAuthError(res.error);
                        } finally {
                          setSigningIn(false);
                        }
                      }}
                      className="shrink-0 px-2.5 py-1.5 border border-[#111111] text-[11px] font-semibold text-[#111111] hover:bg-black hover:text-white transition-colors cursor-pointer"
                    >
                      {signingIn ? 'Signing in…' : 'Sign In'}
                    </button>
                  </div>
                )}
                {authError && (
                  <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2 text-left leading-relaxed break-words">
                    {authError}
                  </p>
                )}
                {directItem && (
                  <div className="bg-white border border-[#E6E2DA] p-3 flex items-center gap-3">
                    <img
                      src={directItem.imageUrl}
                      alt={directItem.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-16 object-cover object-top bg-[#F3F1EC] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-[#A68232] font-semibold">
                        Direct Purchase
                      </p>
                      <p className="text-xs font-semibold text-[#111111] truncate">
                        {directItem.name}
                      </p>
                      <p className="text-[11px] text-[#5C564E] tabular-nums">
                        Size: {directItem.size} · Qty: {directItem.quantity} · {formatINR(directItem.price)}
                      </p>
                    </div>
                  </div>
                )}

                <div className="bg-[#FFF9ED] border border-[#C9A24B]/50 px-3 py-2.5 flex items-start gap-2 text-[11px] text-[#3B3630]">
                  <ShieldCheck className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
                  <span>
                    All details below are strictly private and shared only with Fashion 612 admins for delivering your order.
                  </span>
                </div>

                <div>
                  <label htmlFor="co-name" className="block text-xs font-medium text-[#111111] mb-1">
                    Full Name *
                  </label>
                  <input
                    id="co-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Priya Nair"
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                  />
                </div>

                <div>
                  <label htmlFor="co-phone" className="block text-xs font-medium text-[#111111] mb-1">
                    Mobile Number (WhatsApp updates) *
                  </label>
                  <input
                    id="co-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                  />
                </div>

                {savedAddresses.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#5C564E]">
                      Quick-Fill Saved Address
                    </span>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setFullName(addr.recipientName);
                            setPhone(addr.phone);
                            setHouseBuilding(addr.houseBuilding);
                            setStreetLocality(addr.streetLocality);
                            setCity(addr.city);
                            setStateName(addr.state);
                            setPincode(addr.pincode);
                            setCountry(addr.country || 'India');
                          }}
                          className="shrink-0 text-left px-3 py-2 border border-[#E6E2DA] bg-white hover:border-[#C9A24B] text-[11px] cursor-pointer"
                        >
                          <p className="font-semibold text-[#111111]">{addr.label}</p>
                          <p className="text-[#5C564E]">{addr.city} - {addr.pincode}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="co-house" className="block text-xs font-medium text-[#111111] mb-1">
                    House / Flat / Building *
                  </label>
                  <input
                    id="co-house"
                    type="text"
                    required
                    value={houseBuilding}
                    onChange={(e) => setHouseBuilding(e.target.value)}
                    placeholder="Flat 4B, Lotus Heights"
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                  />
                </div>

                <div>
                  <label htmlFor="co-street" className="block text-xs font-medium text-[#111111] mb-1">
                    Street / Locality / Landmark *
                  </label>
                  <input
                    id="co-street"
                    type="text"
                    required
                    value={streetLocality}
                    onChange={(e) => setStreetLocality(e.target.value)}
                    placeholder="MG Road, Near Metro Station"
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="co-city" className="block text-xs font-medium text-[#111111] mb-1">
                      City *
                    </label>
                    <input
                      id="co-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Mumbai"
                      className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <div>
                    <label htmlFor="co-pin" className="block text-xs font-medium text-[#111111] mb-1">
                      PIN Code *
                    </label>
                    <input
                      id="co-pin"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                      placeholder="400001"
                      className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="co-state" className="block text-xs font-medium text-[#111111] mb-1">
                      State *
                    </label>
                    <select
                      id="co-state"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="co-country" className="block text-xs font-medium text-[#111111] mb-1">
                      Country *
                    </label>
                    <input
                      id="co-country"
                      type="text"
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full bg-white border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="co-billing" className="block text-xs font-medium text-[#5C564E] mb-1">
                    Billing Address (optional — leave blank if same)
                  </label>
                  <input
                    id="co-billing"
                    type="text"
                    value={billingAddress}
                    onChange={(e) => setBillingAddress(e.target.value)}
                    placeholder="Same as delivery address"
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-xs focus:outline-none focus:border-[#111111]"
                  />
                </div>

                {/* Payment Method — Cash on Delivery Available */}
                <fieldset className="pt-1 space-y-2">
                  <legend className="text-xs font-semibold uppercase tracking-wide text-[#111111] mb-1">
                    Payment Method
                  </legend>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={!codEnabled}
                      onClick={() => setPaymentMethod('COD')}
                      className={`p-3 text-left border transition-colors cursor-pointer ${
                        codEnabled && paymentMethod === 'COD'
                          ? 'bg-black text-white border-black'
                          : 'bg-[#F3F1EC] text-[#5C564E] border-[#E6E2DA] cursor-not-allowed'
                      }`}
                    >
                      <div className="text-xs font-semibold">
                        Cash on Delivery (COD) {codEnabled ? '— Available' : '— Paused'}
                      </div>
                      <div className={`text-[11px] mt-0.5 ${codEnabled ? 'text-[#DFBE6F]' : 'text-[#5C564E]'}`}>
                        Pay cash at your doorstep when your order arrives.
                      </div>
                    </button>
                  </div>
                </fieldset>

                {/* Privacy Terms & Conditions (locked once accepted) */}
                {profile?.termsAccepted ? (
                  <div className="bg-[#2D6A4F]/5 border border-[#2D6A4F]/25 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2D6A4F]">
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>Terms &amp; Conditions Accepted</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTermsDetail((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A68232] hover:underline cursor-pointer shrink-0"
                      >
                        <span>{showTermsDetail ? 'Hide' : 'View Terms'}</span>
                        {showTermsDetail ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    {showTermsDetail && (
                      <div className="bg-white border border-[#E6E2DA] p-2.5 text-[11px] text-[#5C564E] whitespace-pre-line leading-relaxed max-h-40 overflow-y-auto">
                        {siteTexts.termsBody}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-white border border-[#E6E2DA] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111111]">
                        {siteTexts.termsTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTermsDetail((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A68232] hover:underline cursor-pointer shrink-0"
                      >
                        <span>{showTermsDetail ? 'Hide' : 'Read Terms'}</span>
                        {showTermsDetail ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {showTermsDetail && (
                      <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-3 text-[11px] text-[#5C564E] whitespace-pre-line leading-relaxed max-h-44 overflow-y-auto">
                        {siteTexts.termsBody}
                      </div>
                    )}

                    <label className="flex items-start gap-2.5 text-[11px] text-[#3B3630] leading-relaxed cursor-pointer">
                      <input
                        id="co-terms"
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        className="mt-0.5 accent-black shrink-0"
                      />
                      <span>{siteTexts.termsCheckboxLabel}</span>
                    </label>
                  </div>
                )}

                {/* Coupon Code inside Checkout (works for Direct Buy & Bag) */}
                <div className="bg-white border border-[#E6E2DA] p-3.5 space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wide text-[#111111]">
                    Apply Coupon Code
                  </span>
                  {couponControl}
                </div>

                {/* Full Price Calculation Preview */}
                <div className="bg-white border border-[#E6E2DA] p-3.5 space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wide text-[#111111]">
                    Price Details
                  </span>
                  {priceBreakdown}
                </div>

                {formError && (
                  <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full py-3.5 bg-black text-white text-sm font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
                >
                  Review Order · {formatINR(totals.total)}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Step 2.5: Review & Price Calculation Confirmation before placing order */}
        {step === 'review' && (
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="bg-white border border-[#E6E2DA] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#111111]">
                  Items ({totals.itemCount})
                </span>
                <span className="text-[11px] font-medium text-[#A68232]">
                  Cash on Delivery
                </span>
              </div>
              <ul className="divide-y divide-[#E6E2DA]">
                {activeItems.map((item) => (
                  <li key={getCartItemKey(item)} className="py-2.5 first:pt-0 last:pb-0 flex gap-3">
                    <img
                      src={optimizeCloudinaryUrl(item.imageUrl, { width: 200 })}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-14 h-18 object-cover object-top bg-[#F3F1EC] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-[#111111] line-clamp-2 leading-snug">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[#5C564E] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        {item.color && item.color !== 'Standard' && (
                          <span className="inline-flex items-center gap-1 text-[#111111] font-medium">
                            <span
                              className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                                isLightSwatchHex(item.colorHex || suggestColorHex(item.color))
                                  ? 'border-[#BDB5A8]'
                                  : 'border-black/15'
                              }`}
                              style={{ backgroundColor: item.colorHex || suggestColorHex(item.color) }}
                              aria-hidden="true"
                            />
                            <span>Colour: {item.color}</span>
                          </span>
                        )}
                        <span>Size: {item.size} · Qty: {item.quantity}</span>
                      </p>
                      <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                        <span className="text-xs font-semibold text-[#111111]">
                          {formatINR(item.price * item.quantity)}
                        </span>
                        {item.mrp > item.price && (
                          <span className="text-[11px] text-[#787168] line-through">
                            {formatINR(item.mrp * item.quantity)}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-[#E6E2DA] p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold uppercase tracking-wide text-[#111111]">
                  Delivery Address
                </span>
                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  className="text-[11px] font-medium text-[#A68232] hover:underline cursor-pointer"
                >
                  Edit
                </button>
              </div>
              <p className="font-semibold text-[#111111]">{fullName.trim()}</p>
              <p className="text-[#5C564E] tabular-nums">{normalizePhoneDigits(phone)}</p>
              <p className="text-[#5C564E] leading-relaxed">
                {[houseBuilding.trim(), streetLocality.trim()].filter(Boolean).join(', ')}
                <br />
                {city.trim()}, {stateName} - {pincode.trim()}
                {country.trim() && country.trim() !== 'India' ? `, ${country.trim()}` : ''}
              </p>
            </div>

            <div className="bg-white border border-[#E6E2DA] p-3.5 space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wide text-[#111111]">
                Coupon Code
              </span>
              {couponControl}
            </div>

            <div className="bg-white border border-[#E6E2DA] p-3.5 space-y-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wide text-[#111111]">
                Order Calculation
              </span>
              {priceBreakdown}
              <p className="text-[11px] text-[#5C564E] pt-1 border-t border-[#E6E2DA]">
                Payment Method: <strong className="text-[#111111]">Cash on Delivery (COD)</strong> — Pay {formatINR(totals.total)} when your order arrives.
              </p>
            </div>

            {formError && (
              <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2">
                {formError}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={placing}
                onClick={() => setStep('checkout')}
                className="px-4 py-3.5 border border-[#111111] bg-white text-xs font-semibold text-[#111111] hover:bg-[#F3F1EC] transition-colors cursor-pointer disabled:opacity-50"
              >
                Edit
              </button>
              <button
                type="button"
                disabled={placing || maintenanceActive}
                onClick={handlePlaceOrder}
                className="flex-1 py-3.5 bg-[#C9A24B] text-black text-sm font-semibold hover:bg-[#B08B36] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {maintenanceActive
                  ? 'Site in Maintenance'
                  : placing
                  ? 'Placing Order...'
                  : `Confirm Order · ${formatINR(totals.total)}`}
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Confirmation */}
        {step === 'confirmed' && confirmedOrder && (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center text-center justify-center">
            <CheckCircle2 className="w-12 h-12 text-[#2D6A4F] mb-3" />
            <h3 className="font-display text-3xl text-[#111111] mb-1">
              Thank You, {confirmedOrder.customerName.split(' ')[0]}
            </h3>
            <p className="text-sm text-[#5C564E] mb-4">
              Order <span className="font-mono font-semibold text-[#111111]">{confirmedOrder.orderNumber}</span> has been placed.
            </p>

            <div className="w-full bg-white border border-[#E6E2DA] p-4 text-left text-xs space-y-2 mb-6 tabular-nums">
              {confirmedOrder.trackingId && (
                <div className="flex justify-between gap-2 pb-2 border-b border-[#E6E2DA]">
                  <span className="text-[#5C564E]">Unique Tracking Code</span>
                  <span className="font-mono font-semibold text-[#A68232] select-all">
                    {confirmedOrder.trackingId}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#5C564E]">Payment</span>
                <span className="font-medium text-[#111111]">{confirmedOrder.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5C564E]">Total Amount</span>
                <span className="font-semibold text-[#111111]">{formatINR(confirmedOrder.total)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#5C564E] shrink-0">Deliver to</span>
                <span className="text-[#111111] text-right">
                  {confirmedOrder.city}, {confirmedOrder.state} - {confirmedOrder.pincode}
                </span>
              </div>
              {confirmedOrder.items.length > 0 && (
                <div className="pt-2 border-t border-[#E6E2DA] space-y-2">
                  {confirmedOrder.items.map((it, idx) => (
                    <div key={`${it.productId}-${it.size}-${it.color || idx}`} className="flex items-center gap-2.5">
                      <img
                        src={it.imageUrl}
                        alt={it.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-11 object-cover object-top bg-[#F3F1EC] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium text-[#111111] truncate">{it.name}</p>
                        <p className="text-[10px] text-[#5C564E] flex flex-wrap items-center gap-x-1.5">
                          {it.color && it.color !== 'Standard' && (
                            <span className="inline-flex items-center gap-1 text-[#111111] font-medium">
                              <span
                                className={`w-2 h-2 rounded-full border shrink-0 ${
                                  isLightSwatchHex(it.colorHex || suggestColorHex(it.color))
                                    ? 'border-[#BDB5A8]'
                                    : 'border-black/15'
                                }`}
                                style={{ backgroundColor: it.colorHex || suggestColorHex(it.color) }}
                                aria-hidden="true"
                              />
                              <span>Colour: {it.color}</span>
                            </span>
                          )}
                          <span>Size: {it.size} · Qty: {it.quantity}</span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(() => {
              const waHref = buildWhatsAppOrderUrl(
                storeConfig.partnerOnePhone || storeConfig.whatsappNumber,
                confirmedOrder
              );
              if (!waHref) return null;
              return (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 bg-[#C9A24B] text-black text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#B08B36] transition-colors mb-2.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Send Order on WhatsApp</span>
                </a>
              );
            })()}

            <button
              type="button"
              onClick={() => {
                setStep('bag');
                onClose();
                onViewOrders();
              }}
              className="w-full py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#222222] transition-colors cursor-pointer mb-2.5"
            >
              {user ? 'View My Orders' : 'Track This Order'}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('bag');
                onClose();
              }}
              className="w-full py-2.5 border border-[#E6E2DA] text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
