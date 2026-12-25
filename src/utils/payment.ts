import { PaymentMethod, PaymentStatus, StorePublicConfig } from '../types';

export interface PaymentGatewayStatus {
  provider: 'razorpay';
  configured: boolean;
  mode: 'unavailable' | 'test' | 'live';
  message: string;
}

export interface PaymentIntentRequest {
  orderNumber: string;
  amountInr: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}

export interface PaymentIntentResult {
  ok: boolean;
  gateway: 'razorpay' | 'cod';
  paymentStatus: PaymentStatus;
  error?: string;
}

export function getRazorpayGatewayStatus(
  config?: Pick<StorePublicConfig, 'onlinePaymentsEnabled'>
): PaymentGatewayStatus {
  const hasPublicKey = Boolean(
    typeof import.meta !== 'undefined' &&
      import.meta.env &&
      import.meta.env.VITE_RAZORPAY_KEY_ID
  );
  if (!config?.onlinePaymentsEnabled || !hasPublicKey) {
    return {
      provider: 'razorpay',
      configured: false,
      mode: 'unavailable',
      message:
        'Prepaid online payments (Razorpay) are currently unavailable. Please choose Cash on Delivery (COD) to complete your order.',
    };
  }
  return {
    provider: 'razorpay',
    configured: false,
    mode: 'unavailable',
    message:
      'Server-side payment verification endpoint is required before enabling live Razorpay checkout.',
  };
}

export function getInitialPaymentStatus(method: PaymentMethod): PaymentStatus {
  if (method === 'COD') return 'cod_pending';
  return 'pending';
}

export function isPaymentMethodAvailable(
  method: PaymentMethod,
  config?: Pick<StorePublicConfig, 'codEnabled' | 'onlinePaymentsEnabled'>
): boolean {
  if (method === 'COD') return config?.codEnabled !== false;
  if (method === 'RAZORPAY' || method === 'UPI') {
    return Boolean(config?.onlinePaymentsEnabled && getRazorpayGatewayStatus(config).configured);
  }
  return false;
}

/**
 * Placeholder adapter interface for future server-verified Razorpay integration.
 * Deliberately refuses to fake payment success.
 */
export async function createOnlinePaymentIntent(
  _req: PaymentIntentRequest
): Promise<PaymentIntentResult> {
  return {
    ok: false,
    gateway: 'razorpay',
    paymentStatus: 'failed',
    error:
      'Online prepaid payments (Razorpay) are not connected yet. No money was charged. Please select Cash on Delivery.',
  };
}
