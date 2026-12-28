import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { INDIAN_STATES } from '../constants';
import {
  Order,
  OrderStatus,
  Product,
  SavedAddress,
  StorePublicConfig,
  StoreSiteTexts,
  UserProfile,
} from '../types';
import {
  buildWhatsAppOrderUrl,
  formatINR,
  isValidIndianPhone,
  isValidIndianPincode,
  normalizePhoneDigits,
} from '../utils/commerce';
import {
  formatOrderAddress,
  getOrderStatusLabel,
  isLightSwatchHex,
  isProductPurchasable,
  suggestColorHex,
} from '../utils/inventory';
import {
  cancelCustomerOrder,
  deleteCustomerAddress,
  fetchCustomerOrders,
  fetchSavedAddresses,
  formatOrderDate,
  requestOrderReturn,
  saveCustomerAddress,
  upsertUserProfile,
} from '../services/store';
import { ProductCard } from './ProductCard';

interface AccountViewProps {
  user: User;
  profile: UserProfile | null;
  isAdmin: boolean;
  products: Product[];
  wishlistIds: string[];
  storeConfig: StorePublicConfig;
  siteTexts: StoreSiteTexts;
  initialTab?: 'orders' | 'wishlist' | 'profile';
  ordersRefreshKey?: number;
  needsOnboarding?: boolean;
  onTabChange?: (tab: 'orders' | 'wishlist' | 'profile') => void;
  onBack?: () => void;
  onSignOut: () => Promise<void>;
  onOpenAdmin: () => void;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
  onProfileSaved: (updated: UserProfile) => void;
}

const ORDER_STEPS: OrderStatus[] = [
  'placed',
  'confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
];

function getStepIndex(status: OrderStatus): number {
  if (status === 'placed' || status === 'pending') return 0;
  return ORDER_STEPS.indexOf(status);
}

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  cod_pending: 'COD · Pay on Delivery',
  pending: 'Payment Pending',
  paid: 'Paid',
  failed: 'Payment Failed',
  refunded: 'Refunded',
};

const RETURN_STATUS_LABEL: Record<string, string> = {
  none: '',
  requested: 'Return Requested (Under Review)',
  approved: 'Return Approved',
  rejected: 'Return Rejected',
  restocked: 'Return Completed',
};

export function AccountView({
  user,
  profile,
  isAdmin,
  products,
  wishlistIds,
  storeConfig,
  siteTexts,
  initialTab = 'orders',
  ordersRefreshKey = 0,
  needsOnboarding = false,
  onTabChange,
  onBack,
  onSignOut,
  onOpenAdmin,
  onSelectProduct,
  onToggleWishlist,
  onQuickAdd,
  onProfileSaved,
}: AccountViewProps) {
  const [tab, setTab] = useState<'orders' | 'wishlist' | 'profile'>(initialTab);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [returnOrderId, setReturnOrderId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrRecipient, setAddrRecipient] = useState(profile?.displayName || user.displayName || '');
  const [addrPhone, setAddrPhone] = useState(profile?.phone || '');
  const [addrHouse, setAddrHouse] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrCity, setAddrCity] = useState(profile?.city || '');
  const [addrState, setAddrState] = useState(profile?.state || 'Maharashtra');
  const [addrPin, setAddrPin] = useState(profile?.pincode || '');
  const [addrMsg, setAddrMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [savingAddr, setSavingAddr] = useState(false);

  const [displayName, setDisplayName] = useState(profile?.displayName || user.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [city, setCity] = useState(profile?.city || '');
  const [stateName, setStateName] = useState(profile?.state || 'Maharashtra');
  const [pincode, setPincode] = useState(profile?.pincode || '');
  const [termsAccepted, setTermsAccepted] = useState(Boolean(profile?.termsAccepted));
  const [showTermsDetail, setShowTermsDetail] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setDisplayName(profile?.displayName || user.displayName || '');
    setPhone(profile?.phone || '');
    setAddress(profile?.address || '');
    setCity(profile?.city || '');
    setStateName(profile?.state || 'Maharashtra');
    setPincode(profile?.pincode || '');
    setTermsAccepted(Boolean(profile?.termsAccepted));
  }, [profile, user]);

  useEffect(() => {
    let active = true;
    setLoadingOrders(true);
    setOrdersError('');
    fetchCustomerOrders(user.uid)
      .then((list) => {
        if (active) setOrders(list);
      })
      .catch(() => {
        if (active) {
          setOrders([]);
          setOrdersError(
            'Could not load your orders right now. Please check your connection and try again.'
          );
        }
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });
    return () => {
      active = false;
    };
  }, [user.uid, ordersRefreshKey, retryCount]);

  useEffect(() => {
    let active = true;
    fetchSavedAddresses(user.uid).then((list) => {
      if (active) setSavedAddresses(list);
    });
    return () => {
      active = false;
    };
  }, [user.uid]);

  const handleCancelOrder = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      await cancelCustomerOrder(orderId);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o))
      );
    } finally {
      setCancellingId(null);
    }
  };

  const handleSubmitReturn = async (orderId: string) => {
    const clean = returnReason.trim();
    if (clean.length < 5) {
      setOrdersError('Please share a brief reason for your return request (at least 5 characters).');
      return;
    }
    setSubmittingReturn(true);
    setOrdersError('');
    try {
      await requestOrderReturn(orderId, clean);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, returnStatus: 'requested', returnReason: clean } : o
        )
      );
      setReturnOrderId(null);
      setReturnReason('');
    } catch {
      setOrdersError('Could not submit your return request right now. Please try WhatsApp Order Help.');
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrMsg(null);
    if (addrRecipient.trim().length < 2) {
      setAddrMsg({ kind: 'err', text: 'Please enter the recipient name.' });
      return;
    }
    if (!isValidIndianPhone(addrPhone)) {
      setAddrMsg({ kind: 'err', text: 'Please enter a valid 10-digit Indian mobile number.' });
      return;
    }
    if (addrHouse.trim().length < 2 || addrStreet.trim().length < 3) {
      setAddrMsg({ kind: 'err', text: 'Please enter both house/building and street/locality.' });
      return;
    }
    if (addrCity.trim().length < 2) {
      setAddrMsg({ kind: 'err', text: 'Please enter your city.' });
      return;
    }
    if (!isValidIndianPincode(addrPin)) {
      setAddrMsg({ kind: 'err', text: 'Please enter a valid 6-digit PIN code.' });
      return;
    }
    setSavingAddr(true);
    const id = `addr_${Date.now()}`;
    const nextAddr: Omit<SavedAddress, 'updatedAt'> = {
      id,
      label: addrLabel.trim() || 'Home',
      recipientName: addrRecipient.trim(),
      phone: normalizePhoneDigits(addrPhone),
      houseBuilding: addrHouse.trim(),
      streetLocality: addrStreet.trim(),
      city: addrCity.trim(),
      state: addrState,
      pincode: addrPin.trim(),
      country: 'India',
      isDefault: savedAddresses.length === 0,
    };
    try {
      await saveCustomerAddress(user.uid, nextAddr);
      setSavedAddresses((prev) => [nextAddr, ...prev]);
      setAddrHouse('');
      setAddrStreet('');
      setShowAddrForm(false);
      setAddrMsg({ kind: 'ok', text: 'Address saved to your account.' });
    } catch {
      setAddrMsg({ kind: 'err', text: 'Could not save address. Please try again.' });
    } finally {
      setSavingAddr(false);
    }
  };

  const handleDeleteAddress = async (addrId: string) => {
    try {
      await deleteCustomerAddress(user.uid, addrId);
      setSavedAddresses((prev) => prev.filter((a) => a.id !== addrId));
    } catch {
      setAddrMsg({ kind: 'err', text: 'Could not delete address right now.' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    if (displayName.trim().length < 2) {
      setProfileMsg({ kind: 'err', text: 'Please enter your full name.' });
      return;
    }
    if (!isValidIndianPhone(phone)) {
      setProfileMsg({ kind: 'err', text: 'Please enter a valid 10-digit Indian mobile number.' });
      return;
    }
    if (address.trim().length < 6) {
      setProfileMsg({ kind: 'err', text: 'Please enter your complete delivery address.' });
      return;
    }
    if (city.trim().length < 2) {
      setProfileMsg({ kind: 'err', text: 'Please enter your city.' });
      return;
    }
    if (!isValidIndianPincode(pincode)) {
      setProfileMsg({ kind: 'err', text: 'Please enter a valid 6-digit Indian PIN code.' });
      return;
    }
    if (!profile?.termsAccepted && !termsAccepted) {
      setProfileMsg({
        kind: 'err',
        text: 'Please tick the Terms & Conditions checkbox to confirm how your details are used.',
      });
      return;
    }

    setSavingProfile(true);
    const cleanedPhone = normalizePhoneDigits(phone);
    try {
      await upsertUserProfile(user, {
        displayName: displayName.trim(),
        phone: cleanedPhone,
        address: address.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        termsAccepted: true,
      });
      onProfileSaved({
        userId: user.uid,
        email: user.email || '',
        displayName: displayName.trim(),
        phone: cleanedPhone,
        address: address.trim(),
        city: city.trim(),
        state: stateName,
        pincode: pincode.trim(),
        termsAccepted: true,
        termsAcceptedAt: profile?.termsAcceptedAt || new Date(),
        createdAt: profile?.createdAt,
      });
      setProfileMsg({
        kind: 'ok',
        text: profile?.termsAccepted
          ? 'Your name, mobile number, and delivery address have been updated.'
          : 'Delivery details and privacy consent saved securely.',
      });
    } catch {
      setProfileMsg({ kind: 'err', text: 'Could not save changes. Please try again.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));
  const isProfileIncomplete =
    !profile?.displayName ||
    !profile?.phone ||
    !profile?.address ||
    !profile?.city ||
    !profile?.pincode ||
    !profile?.termsAccepted;

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-12">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C564E] hover:text-[#111111] mb-4 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Collection</span>
        </button>
      )}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E2DA]">
        <div>
          <p className="text-xs text-[#5C564E] mb-1">Fashion 612 Account</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
            {profile?.displayName || user.displayName || 'Welcome'}
          </h1>
          <p className="text-xs text-[#5C564E] mt-1">{user.email}</p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#C9A24B] text-black text-xs font-semibold hover:bg-[#B08B36] transition-colors cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Partner Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 border border-[#E6E2DA] bg-white text-xs font-medium text-[#111111] hover:border-[#111111] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {(needsOnboarding || isProfileIncomplete) && (
        <div className="mt-6 bg-[#FFF9ED] border border-[#C9A24B]/60 p-4 flex items-start gap-3 text-xs text-[#3B3630]">
          <AlertCircle className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-[#111111] mb-0.5">
              Complete your buyer details to purchase
            </p>
            <p className="leading-relaxed">
              Please fill in your full name, 10-digit mobile number, full delivery address, and accept the Order Privacy Terms below. Your details are strictly private and visible only to Fashion 612 admins.
            </p>
            {tab !== 'profile' && (
              <button
                type="button"
                onClick={() => setTab('profile')}
                className="mt-2 font-semibold text-[#A68232] underline cursor-pointer"
              >
                Complete Details Now
              </button>
            )}
          </div>
        </div>
      )}

      {/* Interactive Tab Bar */}
      <div className="flex items-center gap-1 mt-6 mb-8 bg-[#F3F1EC] p-1 w-fit max-w-full overflow-x-auto scrollbar-none">
        {(
          [
            { id: 'orders', label: `Orders (${orders.length})` },
            { id: 'wishlist', label: `Wishlist (${wishlistedProducts.length})` },
            { id: 'profile', label: 'My Details' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              onTabChange?.(t.id);
            }}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'bg-white text-[#111111] shadow-sm'
                : 'text-[#5C564E] hover:text-[#111111]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Orders & Tracking */}
      {tab === 'orders' && (
        <div>
          {loadingOrders ? (
            <div className="bg-white border border-[#E6E2DA] p-8 text-center text-sm text-[#5C564E]">
              Loading your orders...
            </div>
          ) : ordersError ? (
            <div className="bg-white border border-[#E6E2DA] p-8 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-[#9E2A2B] mx-auto" />
              <p className="text-sm text-[#9E2A2B]">{ordersError}</p>
              <button
                type="button"
                onClick={() => setRetryCount((n) => n + 1)}
                className="px-5 py-2 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white border border-[#E6E2DA] p-10 text-center">
              <Package className="w-8 h-8 text-[#C9A24B] mx-auto mb-3" />
              <h2 className="font-display text-2xl text-[#111111] mb-1">
                No orders yet
              </h2>
              <p className="text-sm text-[#5C564E]">
                Once you place an order, live status updates and courier tracking will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {orders.map((order) => {
                const stepIdx = getStepIndex(order.status);
                const isExpanded = expandedOrderId === order.id;
                const returnNote = order.returnStatus ? RETURN_STATUS_LABEL[order.returnStatus] : '';
                const canRequestReturn =
                  order.status === 'delivered' &&
                  (!order.returnStatus || order.returnStatus === 'none');
                return (
                  <div
                    key={order.id}
                    className="bg-white border border-[#E6E2DA] p-5 sm:p-6"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E6E2DA]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#111111]">
                          <span className="font-mono">{order.orderNumber}</span>
                          <span className="text-[#5C564E] font-normal">·</span>
                          <span
                            className={
                              order.status === 'cancelled' || order.status === 'returned'
                                ? 'text-[#9E2A2B]'
                                : order.status === 'delivered'
                                ? 'text-[#2D6A4F]'
                                : 'text-[#A68232]'
                            }
                          >
                            {getOrderStatusLabel(order.status)}
                          </span>
                        </div>
                        <p className="text-xs text-[#5C564E] mt-0.5 tabular-nums">
                          {formatOrderDate(order.createdAt)} ·{' '}
                          {PAYMENT_STATUS_LABEL[order.paymentStatus || ''] || order.paymentMethod} ·{' '}
                          <span className="font-medium text-[#111111]">
                            {formatINR(order.total)}
                          </span>
                        </p>
                        {returnNote && (
                          <p className="text-xs font-medium text-[#A68232] mt-1">
                            {returnNote}
                            {order.refundStatus && order.refundStatus !== 'none'
                              ? ` · Refund: ${order.refundStatus}`
                              : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOrderId(isExpanded ? null : order.id)
                          }
                          className="inline-flex items-center gap-1 text-[#111111] font-medium hover:text-[#A68232] cursor-pointer"
                        >
                          <span>{isExpanded ? 'Hide Details' : 'Order Details'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {(() => {
                          const waHref = buildWhatsAppOrderUrl(
                            storeConfig.partnerOnePhone || storeConfig.whatsappNumber,
                            order
                          );
                          if (!waHref) return null;
                          return (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-[#A68232] font-medium hover:underline"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Order Help</span>
                            </a>
                          );
                        })()}
                        {(order.status === 'placed' || order.status === 'pending') && (
                          <button
                            type="button"
                            disabled={cancellingId === order.id}
                            onClick={() => handleCancelOrder(order.id)}
                            className="text-[#9E2A2B] hover:underline cursor-pointer disabled:opacity-50"
                          >
                            {cancellingId === order.id ? 'Cancelling...' : 'Cancel Order'}
                          </button>
                        )}
                        {canRequestReturn && (
                          <button
                            type="button"
                            onClick={() => {
                              setReturnOrderId(returnOrderId === order.id ? null : order.id);
                              setReturnReason('');
                            }}
                            className="text-[#111111] underline hover:text-[#A68232] cursor-pointer"
                          >
                            Request Return
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress Track */}
                    {order.status !== 'cancelled' && order.status !== 'returned' && (
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 py-4 border-b border-[#E6E2DA]/70">
                        {ORDER_STEPS.map((st, idx) => {
                          const reached = idx <= stepIdx;
                          return (
                            <div key={st} className="flex flex-col gap-1.5">
                              <div
                                className={`h-1 w-full ${
                                  reached ? 'bg-[#C9A24B]' : 'bg-[#E6E2DA]'
                                }`}
                              />
                              <span
                                className={`text-[10px] sm:text-xs leading-tight ${
                                  reached ? 'text-[#111111] font-medium' : 'text-[#5C564E]'
                                }`}
                              >
                                {getOrderStatusLabel(st)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Expanded Order Details */}
                    {isExpanded && (
                      <div className="mt-4 bg-[#FAF9F6] border border-[#E6E2DA] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div className="space-y-1">
                          <p className="font-semibold text-[#111111]">Delivery Address</p>
                          <p className="text-[#3B3630]">{order.customerName}</p>
                          <p className="text-[#5C564E]">{formatOrderAddress(order)}</p>
                          <p className="text-[#5C564E] tabular-nums">Phone: {order.phone}</p>
                        </div>
                        <div className="space-y-1 tabular-nums">
                          <p className="font-semibold text-[#111111]">Payment &amp; Summary</p>
                          <p className="text-[#5C564E]">
                            Subtotal: {formatINR(order.subtotal)}
                            {order.discount > 0 ? ` · Discount: -${formatINR(order.discount)}` : ''}
                          </p>
                          <p className="text-[#5C564E]">
                            Shipping: {order.shippingFee === 0 ? 'Free' : formatINR(order.shippingFee)}
                          </p>
                          <p className="font-semibold text-[#111111]">
                            Total Paid/Payable: {formatINR(order.total)}
                          </p>
                          {order.paymentStatus && (
                            <p className="text-[#5C564E]">
                              Payment Status: {PAYMENT_STATUS_LABEL[order.paymentStatus] || order.paymentStatus}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Return Request Form */}
                    {returnOrderId === order.id && (
                      <div className="mt-4 bg-[#FFF9ED] border border-[#C9A24B]/60 p-4 space-y-2.5 text-xs">
                        <p className="font-semibold text-[#111111]">
                          Request Return / Exchange (Within 7 Days of Delivery)
                        </p>
                        <textarea
                          rows={2}
                          value={returnReason}
                          onChange={(e) => setReturnReason(e.target.value)}
                          placeholder="Tell us the issue (e.g., size mismatch, damaged piece, exchange request)..."
                          className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-xs focus:outline-none focus:border-[#111111]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={submittingReturn}
                            onClick={() => handleSubmitReturn(order.id)}
                            className="px-4 py-2 bg-black text-white font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {submittingReturn ? 'Submitting...' : 'Submit Return Request'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setReturnOrderId(null)}
                            className="px-3 py-2 border border-[#E6E2DA] bg-white text-[#5C564E] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {(order.courierName || order.trackingId) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#111111] bg-[#F3F1EC] px-3 py-2.5 mt-4">
                        <div className="flex items-center gap-2">
                          <Truck className="w-3.5 h-3.5 text-[#A68232] shrink-0" />
                          <span>
                            {order.courierName ? `${order.courierName} · ` : ''}
                            Tracking Code:{' '}
                            <span className="font-mono font-semibold text-[#111111] select-all">
                              {order.trackingId || 'Pending'}
                            </span>
                          </span>
                        </div>
                      </div>
                    )}

                    <ul className="divide-y divide-[#E6E2DA]/70 mt-4">
                      {(order.items || []).map((item, idx) => (
                        <li
                          key={`${item.productId}-${item.size}-${item.color || idx}`}
                          className="py-3 flex items-center gap-3.5"
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-16 object-cover object-top bg-[#F3F1EC] shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-[#111111] truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-[#5C564E] tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                              {item.productCode ? (
                                <span className="font-mono">{item.productCode}</span>
                              ) : null}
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
                          </div>
                          <span className="text-sm font-semibold text-[#111111] tabular-nums">
                            {formatINR(item.price * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Wishlist */}
      {tab === 'wishlist' && (
        <div>
          {wishlistedProducts.length === 0 ? (
            <div className="bg-white border border-[#E6E2DA] p-10 text-center">
              <h2 className="font-display text-2xl text-[#111111] mb-1">
                No saved pieces yet
              </h2>
              <p className="text-sm text-[#5C564E]">
                Tap the heart icon on any item to save it for later.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {wishlistedProducts.map((p) => {
                const inStock = isProductPurchasable(p);
                return (
                  <div key={p.id} className="flex flex-col gap-2">
                    <ProductCard
                      product={p}
                      offerBadgeText={siteTexts.offerBadgeText}
                      isWishlisted
                      onSelect={onSelectProduct}
                      onToggleWishlist={onToggleWishlist}
                      onQuickAdd={onQuickAdd}
                    />
                    <button
                      type="button"
                      disabled={!inStock}
                      onClick={() => onQuickAdd(p)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:bg-[#E6E2DA] disabled:text-[#5C564E] disabled:cursor-not-allowed"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>{inStock ? 'Move to Bag' : 'Out of Stock'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Saved Buyer Details, Addresses & Terms */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-2xl text-[#111111]">
              Buyer Details &amp; Delivery Address
            </h2>
            <p className="text-xs text-[#5C564E] mt-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#A68232] shrink-0" />
              <span>
                {profile?.termsAccepted
                  ? 'You can update only your name, mobile number, and delivery address.'
                  : 'Private — shared only with Fashion 612 admins for your orders.'}
              </span>
            </p>
          </div>

          <div>
            <label htmlFor="pf-name" className="block text-xs font-medium text-[#111111] mb-1">
              Full Name *
            </label>
            <input
              id="pf-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Priya Nair"
              className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
            />
          </div>
          <div>
            <label htmlFor="pf-phone" className="block text-xs font-medium text-[#111111] mb-1">
              Mobile Number *
            </label>
            <input
              id="pf-phone"
              type="tel"
              inputMode="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit Indian mobile number"
              className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
            />
          </div>
          <div>
            <label htmlFor="pf-addr" className="block text-xs font-medium text-[#111111] mb-1">
              Full Delivery Address *
            </label>
            <textarea
              id="pf-addr"
              rows={2}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House / Flat no., Building, Street, Landmark"
              className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111] resize-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pf-city" className="block text-xs font-medium text-[#111111] mb-1">
                City *
              </label>
              <input
                id="pf-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
              />
            </div>
            <div>
              <label htmlFor="pf-pin" className="block text-xs font-medium text-[#111111] mb-1">
                PIN Code *
              </label>
              <input
                id="pf-pin"
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="pf-state" className="block text-xs font-medium text-[#111111] mb-1">
              State *
            </label>
            <select
              id="pf-state"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm focus:outline-none focus:border-[#111111]"
            >
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Terms & Conditions (Locked read-only once accepted) */}
          {profile?.termsAccepted ? (
            <div className="bg-[#2D6A4F]/5 border border-[#2D6A4F]/25 p-3.5 space-y-2">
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
                  <span>{showTermsDetail ? 'Hide Terms' : 'View Terms'}</span>
                  {showTermsDetail ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-[#5C564E] leading-relaxed">
                Consent recorded{profile.termsAcceptedAt ? ` on ${formatOrderDate(profile.termsAcceptedAt)}` : ''} and locked. Only your name, mobile number, and delivery address can be updated.
              </p>
              {showTermsDetail && (
                <div className="bg-white border border-[#E6E2DA] p-3 text-[11px] text-[#5C564E] whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto">
                  {siteTexts.termsBody}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111111]">
                  {siteTexts.termsTitle}
                </span>
                <button
                  type="button"
                  onClick={() => setShowTermsDetail((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A68232] hover:underline cursor-pointer shrink-0"
                >
                  <span>{showTermsDetail ? 'Hide Details' : 'Read Full Terms'}</span>
                  {showTermsDetail ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {showTermsDetail && (
                <div className="bg-white border border-[#E6E2DA] p-3 text-[11px] text-[#5C564E] whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto">
                  {siteTexts.termsBody}
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-[#3B3630] leading-relaxed cursor-pointer">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 accent-black shrink-0"
                />
                <span>{siteTexts.termsCheckboxLabel}</span>
              </label>
            </div>
          )}

          {profileMsg && (
            <p
              className={`text-xs px-3 py-2 ${
                profileMsg.kind === 'ok'
                  ? 'text-[#2D6A4F] bg-[#2D6A4F]/10'
                  : 'text-[#9E2A2B] bg-[#9E2A2B]/10'
              }`}
            >
              {profileMsg.text}
            </p>
          )}
          <button
            type="submit"
            disabled={savingProfile}
            className="px-6 py-2.5 bg-black text-white text-sm font-medium hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
          >
            {savingProfile
              ? 'Saving...'
              : profile?.termsAccepted
              ? 'Update Name, Mobile & Address'
              : 'Save Details & Accept Terms'}
          </button>
        </form>

        {/* Saved Delivery Addresses CRUD */}
        <div className="lg:col-span-5 bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl text-[#111111] flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#A68232]" />
                <span>Saved Addresses</span>
              </h2>
              <p className="text-xs text-[#5C564E] mt-0.5">
                Quickly select delivery addresses at checkout.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAddrForm((v) => !v);
                setAddrMsg(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddrForm ? 'Close' : 'Add'}</span>
            </button>
          </div>

          {addrMsg && (
            <p
              className={`text-xs px-3 py-2 ${
                addrMsg.kind === 'ok'
                  ? 'text-[#2D6A4F] bg-[#2D6A4F]/10'
                  : 'text-[#9E2A2B] bg-[#9E2A2B]/10'
              }`}
            >
              {addrMsg.text}
            </p>
          )}

          {showAddrForm && (
            <form onSubmit={handleSaveAddress} className="bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium mb-1">Label</label>
                  <select
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Recipient Name *</label>
                  <input
                    required
                    value={addrRecipient}
                    onChange={(e) => setAddrRecipient(e.target.value)}
                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Mobile Number *</label>
                <input
                  required
                  inputMode="tel"
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">House / Flat / Building *</label>
                <input
                  required
                  value={addrHouse}
                  onChange={(e) => setAddrHouse(e.target.value)}
                  className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Street / Locality / Landmark *</label>
                <input
                  required
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                  className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium mb-1">City *</label>
                  <input
                    required
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">PIN Code *</label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={addrPin}
                    onChange={(e) => setAddrPin(e.target.value.replace(/\D/g, ''))}
                    className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">State *</label>
                <select
                  value={addrState}
                  onChange={(e) => setAddrState(e.target.value)}
                  className="w-full bg-white border border-[#E6E2DA] px-2.5 py-2"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={savingAddr}
                className="w-full py-2 bg-black text-white font-semibold hover:bg-[#C9A24B] hover:text-black cursor-pointer disabled:opacity-60"
              >
                {savingAddr ? 'Saving...' : 'Save Address'}
              </button>
            </form>
          )}

          {savedAddresses.length === 0 ? (
            <p className="text-xs text-[#5C564E] py-4 text-center border border-dashed border-[#E6E2DA]">
              No extra addresses saved yet. Your primary profile address is used automatically at checkout.
            </p>
          ) : (
            <div className="space-y-3">
              {savedAddresses.map((addr) => (
                <div
                  key={addr.id}
                  className="border border-[#E6E2DA] p-3.5 text-xs space-y-1 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#111111]">{addr.label}</span>
                      {addr.isDefault && (
                        <span className="text-[10px] font-semibold text-[#2D6A4F]">Default</span>
                      )}
                    </div>
                    <p className="font-medium text-[#3B3630]">{addr.recipientName}</p>
                    <p className="text-[#5C564E]">
                      {addr.houseBuilding}, {addr.streetLocality}, {addr.city}, {addr.state} - {addr.pincode}
                    </p>
                    <p className="text-[#5C564E] tabular-nums">{addr.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    className="p-1 text-[#5C564E] hover:text-[#9E2A2B] cursor-pointer shrink-0"
                    aria-label={`Remove ${addr.label} address`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      )}
    </section>
  );
}
