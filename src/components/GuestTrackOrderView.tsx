import { ArrowLeft, Package, Search, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { OrderStatus, OrderTrackingRecord } from '../types';
import { formatINR, isValidIndianPhone } from '../utils/commerce';
import { getOrderStatusLabel } from '../utils/inventory';
import { formatOrderDate, lookupGuestOrderTracking } from '../services/store';

interface GuestTrackOrderViewProps {
  onBack: () => void;
  onOpenLogin: () => void;
}

interface SavedGuestOrder {
  orderNumber: string;
  phone: string;
  total: number;
  createdAt: string;
}

const TRACK_STEPS: OrderStatus[] = [
  'placed',
  'confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
];

function getStepIndex(status: OrderStatus): number {
  if (status === 'placed' || status === 'pending') return 0;
  return TRACK_STEPS.indexOf(status);
}

export function GuestTrackOrderView({ onBack, onOpenLogin }: GuestTrackOrderViewProps) {
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OrderTrackingRecord | null>(null);
  const [recentOrders, setRecentOrders] = useState<SavedGuestOrder[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('f612_guest_orders_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as SavedGuestOrder[];
        if (Array.isArray(parsed)) setRecentOrders(parsed.slice(0, 5));
      }
    } catch {
      // ignore
    }
  }, []);

  const runLookup = async (ordNo: string, mob: string) => {
    setError('');
    setResult(null);
    const cleanOrd = ordNo.trim().toUpperCase();
    if (cleanOrd.length < 4) {
      setError('Please enter your Order ID (for example, F612-2026-ABC123).');
      return;
    }
    if (!isValidIndianPhone(mob)) {
      setError('Please enter the 10-digit mobile number used when ordering.');
      return;
    }
    setLoading(true);
    try {
      const found = await lookupGuestOrderTracking(cleanOrd, mob);
      if (!found) {
        setError('No order found with that Order ID and mobile number. Please check both and try again.');
      } else {
        setResult(found);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(orderNumber, phone);
  };

  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C564E] hover:text-[#111111] mb-5 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Shop</span>
      </button>

      <div className="bg-white border border-[#E6E2DA] p-5 sm:p-8 space-y-6">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#A68232] mb-1">
            Order Tracking
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
            Track Your Order
          </h1>
          <p className="text-sm text-[#5C564E] mt-1">
            Check your order status using your Order ID and mobile number — no account needed.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="trk-ord" className="block text-xs font-medium text-[#111111] mb-1">
              Order ID *
            </label>
            <input
              id="trk-ord"
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="e.g. F612-2026-ABC123"
              className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm font-mono uppercase focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div>
            <label htmlFor="trk-phone" className="block text-xs font-medium text-[#111111] mb-1">
              Mobile Number *
            </label>
            <input
              id="trk-phone"
              type="tel"
              inputMode="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile number"
              className="w-full border border-[#E6E2DA] px-3 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#111111]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-black text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'Checking status...' : 'Track Order'}</span>
          </button>
        </form>

        {error && (
          <p className="text-xs text-[#9E2A2B] bg-[#9E2A2B]/10 px-3 py-2.5">
            {error}
          </p>
        )}

        {result && (
          <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E2DA]">
              <div>
                <p className="font-mono text-sm font-semibold text-[#111111]">
                  {result.orderNumber}
                </p>
                <p className="text-xs text-[#5C564E] mt-0.5 tabular-nums">
                  {result.itemCount} item{result.itemCount > 1 ? 's' : ''} · {formatINR(result.total)} · {result.paymentMethod}
                </p>
                {result.itemsSummary && (
                  <p className="text-xs text-[#111111] mt-1 font-medium">
                    {result.itemsSummary}
                  </p>
                )}
              </div>
              <span className="px-2.5 py-1 bg-black text-[#DFBE6F] text-xs font-semibold">
                {getOrderStatusLabel(result.status)}
              </span>
            </div>

            {result.status !== 'cancelled' && result.status !== 'returned' && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {TRACK_STEPS.map((st, idx) => {
                  const reached = idx <= getStepIndex(result.status);
                  return (
                    <div key={st} className="flex flex-col gap-1">
                      <div className={`h-1 w-full ${reached ? 'bg-[#C9A24B]' : 'bg-[#E6E2DA]'}`} />
                      <span
                        className={`text-[10px] leading-tight ${
                          reached ? 'text-[#111111] font-semibold' : 'text-[#5C564E]'
                        }`}
                      >
                        {getOrderStatusLabel(st)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="text-xs text-[#5C564E] space-y-1">
              <p className="flex items-center gap-1.5 text-[#111111]">
                <Truck className="w-3.5 h-3.5 text-[#A68232]" />
                <span>
                  Destination: {result.city}, {result.state}
                </span>
              </p>
              {result.courierName && <p>Courier: {result.courierName}</p>}
              {result.trackingId && (
                <p>
                  Tracking Code: <span className="font-mono text-[#111111]">{result.trackingId}</span>
                </p>
              )}
              <p>Last updated: {formatOrderDate(result.updatedAt)}</p>
            </div>
          </div>
        )}

        {recentOrders.length > 0 && (
          <div className="pt-4 border-t border-[#E6E2DA] space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5C564E]">
              Recent Guest Orders on This Device
            </h2>
            <div className="space-y-2">
              {recentOrders.map((ro) => (
                <button
                  key={`${ro.orderNumber}_${ro.phone}`}
                  type="button"
                  onClick={() => {
                    setOrderNumber(ro.orderNumber);
                    setPhone(ro.phone);
                    runLookup(ro.orderNumber, ro.phone);
                  }}
                  className="w-full text-left p-3 border border-[#E6E2DA] hover:border-[#C9A24B] flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-mono font-semibold text-[#111111]">
                    <Package className="w-3.5 h-3.5 text-[#A68232]" />
                    {ro.orderNumber}
                  </span>
                  <span className="text-[#5C564E] tabular-nums">{formatINR(ro.total)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-[#E6E2DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#5C564E]">
          <span>Have an account? Sign in to see your full order history.</span>
          <button
            type="button"
            onClick={onOpenLogin}
            className="px-4 py-2 border border-[#111111] text-[#111111] font-semibold hover:bg-black hover:text-white transition-colors cursor-pointer shrink-0"
          >
            Sign In / Sign Up
          </button>
        </div>
      </div>
    </section>
  );
}
