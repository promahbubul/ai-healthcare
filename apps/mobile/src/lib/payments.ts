import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

/**
 * Online visits are paid on the SSLCommerz page (bKash, Nagad, Rocket, cards).
 *
 * The server makes the page (POST /appointments/:id/payment → payment.payUrl). We open it in an
 * in-app browser; when the patient is done, the server sends them back to
 * `mobile://payment-result?status=paid|failed|cancelled|pending&appointmentId=…`, which closes it.
 * The server checks the payment with SSLCommerz itself: the status here is only for what to show
 * next, so always refetch the appointment after.
 */
export type PaymentOutcome = 'paid' | 'failed' | 'cancelled' | 'pending' | 'closed';

/** where the server sends the patient back (backend PAYMENT_RETURN_URL) */
export const PAYMENT_RETURN_URL = 'mobile://payment-result';

export async function openPaymentPage(payUrl: string): Promise<PaymentOutcome> {
  const result = await WebBrowser.openAuthSessionAsync(payUrl, PAYMENT_RETURN_URL);
  // closed by the patient before finishing: nothing is known, refetch
  if (result.type !== 'success') return 'closed';
  const status = Linking.parse(result.url).queryParams?.status;
  return status === 'paid' || status === 'failed' || status === 'cancelled' || status === 'pending' ? status : 'pending';
}

/** the ways to pay the demo sheet offers (SSLCommerz shows the same and more) */
export const DEMO_METHODS = [
  { id: 'bKash', label: 'bKash', icon: 'cellphone' },
  { id: 'Nagad', label: 'Nagad', icon: 'cellphone' },
  { id: 'Rocket', label: 'Rocket', icon: 'cellphone' },
  { id: 'Card', label: 'Visa, Mastercard or Amex card', icon: 'credit-card-outline' },
] as const;

/** "14:05" left to pay */
export function timeLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
