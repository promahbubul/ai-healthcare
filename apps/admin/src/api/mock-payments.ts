/**
 * Demo payments for the Payments page (VITE_API_URL empty). In-memory only.
 * Mirrors the backend: each payment keeps the commission rate it was made at,
 * and refunds earn nobody anything.
 */
import { actor, clone, DAY, HOUR, log, newId, notFound, now, wait } from './mock-util';
import type { AdminPayment, CommissionInfo, CommissionRate, PaymentStatus, PaymentSummary, PaymentTotals } from './types';

const DOCTORS = [
  { id: 'doc1', fullName: 'Dr. Farhana Akter', fee: 800 },
  { id: 'doc2', fullName: 'Dr. Rakib Hasan', fee: 1000 },
  { id: 'doc3', fullName: 'Dr. Mitu Akter', fee: 700 },
  { id: 'doc4', fullName: 'Dr. Tanvir Ahmed', fee: 1200 },
  { id: 'doc5', fullName: 'Dr. Sadia Chowdhury', fee: 600 },
];

const rates: CommissionRate[] = [
  { id: 'cr1', percent: '10.00', note: 'Launch rate', createdAt: new Date(now - 20 * DAY).toISOString(), createdBy: { id: 'a1', fullName: 'Shapla Admin' } },
];

const paisa = (s: string | number) => Math.round(Number(s) * 100);
const taka = (p: number) => (p / 100).toFixed(2);

function rateAt(at: number) {
  const r = rates.find((x) => new Date(x.createdAt).getTime() <= at);
  return r ? Number(r.percent) : 0;
}

let seed = 7;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

const payments: AdminPayment[] = Array.from({ length: 46 }, (_, i): AdminPayment => {
  const d = DOCTORS[i % DOCTORS.length];
  const created = now - Math.floor(rand() * 40 * DAY) - HOUR;
  const roll = rand();
  const status: PaymentStatus =
    i === 3 ? 'REFUND_PENDING' : roll < 0.72 ? 'SUCCEEDED' : roll < 0.84 ? 'REFUNDED' : roll < 0.92 ? 'CANCELLED' : 'FAILED';
  const paid = status === 'SUCCEEDED' || status === 'REFUNDED' || status === 'REFUND_PENDING';
  const percent = rateAt(created);
  const total = paisa(d.fee);
  const commission = Math.round((total * percent) / 100);
  const fee = Math.round(total * 0.0185);
  const reasons = ['You cancelled the visit', 'The doctor cancelled the visit', 'The doctor could not see you in this session'];
  return {
    id: `pay${i + 1}`,
    status,
    provider: 'sslcommerz',
    transactionId: `AH${(1_000_000 + i * 7919).toString(16).toUpperCase()}`,
    bankTransactionId: paid ? `2612${100000 + i}` : null,
    amount: taka(total),
    currency: 'BDT',
    commissionPercent: percent.toFixed(2),
    commissionAmount: taka(commission),
    doctorAmount: taka(total - commission),
    storeAmount: paid ? taka(total - fee) : null,
    method: paid ? ['BKASH-BKash', 'NAGAD-Nagad', 'VISA-Dutch Bangla', 'ROCKET-Rocket'][i % 4] : null,
    paidAt: paid ? new Date(created + 3 * 60_000).toISOString() : null,
    failureReason: status === 'FAILED' ? 'Payment gateway error' : status === 'CANCELLED' ? 'Not paid in time' : null,
    refund:
      status === 'REFUNDED' || status === 'REFUND_PENDING'
        ? {
            amount: taka(total),
            reason: reasons[i % reasons.length],
            requestedAt: new Date(created + DAY).toISOString(),
            refundedAt: status === 'REFUNDED' ? new Date(created + DAY + HOUR).toISOString() : null,
            attempts: status === 'REFUND_PENDING' ? 5 : 1,
            error: status === 'REFUND_PENDING' ? 'Refund API not enabled for this store' : null,
          }
        : null,
    createdAt: new Date(created).toISOString(),
    appointment: {
      id: `ap${i + 1}`,
      type: 'ONLINE' as const,
      status: status === 'SUCCEEDED' ? 'COMPLETED' : 'CANCELLED',
      startsAt: new Date(created + 2 * DAY).toISOString(),
      doctor: { id: d.id, fullName: d.fullName },
      patient: { id: `p${i}`, label: `Patient #${(4096 + i * 37).toString(16).toUpperCase()}` },
    },
  };
}).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export async function getCommission(): Promise<CommissionInfo> {
  await wait();
  return clone({ current: rates[0] ?? null, percent: rates[0]?.percent ?? '0.00', history: rates.slice(0, 20) });
}

export async function setCommission(percent: number, note?: string): Promise<CommissionInfo> {
  await wait(500);
  if (!(percent >= 0 && percent <= 50)) throw new Error('Commission must be between 0% and 50%');
  const before = rates[0]?.percent ?? '0.00';
  rates.unshift({ id: newId('cr'), percent: percent.toFixed(2), note: note || null, createdAt: new Date().toISOString(), createdBy: { id: 'a1', fullName: actor() } });
  log('payments.commission.changed', 'Commission', `${before}% → ${percent.toFixed(2)}%${note ? ` · ${note}` : ''}`);
  return getCommission();
}

export async function getPayments(): Promise<AdminPayment[]> {
  await wait();
  return clone(payments);
}

export async function getPaymentSummary(from: string, to: string): Promise<PaymentSummary> {
  await wait();
  const f = new Date(from).getTime();
  const t = new Date(to).getTime();
  const empty = () => ({ paidCount: 0, refundCount: 0, gross: 0, commission: 0, doctorShare: 0, refunded: 0, gatewayFees: 0 });
  const total = empty();
  const byDoctor = new Map<string, ReturnType<typeof empty> & { doctorId: string; doctorName: string }>();
  for (const p of payments) {
    if (!p.paidAt) continue;
    const at = new Date(p.paidAt).getTime();
    if (at < f || at >= t) continue;
    const d = p.appointment.doctor;
    const line = byDoctor.get(d.id) ?? { ...empty(), doctorId: d.id, doctorName: d.fullName };
    for (const x of [line, total]) {
      if (p.status === 'SUCCEEDED') {
        x.paidCount++;
        x.gross += paisa(p.amount);
        x.commission += paisa(p.commissionAmount);
        x.doctorShare += paisa(p.doctorAmount);
      } else {
        x.refundCount++;
        x.refunded += paisa(p.refund?.amount ?? p.amount);
      }
      if (p.storeAmount) x.gatewayFees += paisa(p.amount) - paisa(p.storeAmount);
    }
    byDoctor.set(d.id, line);
  }
  const out = (x: ReturnType<typeof empty>): PaymentTotals => ({
    paidCount: x.paidCount,
    refundCount: x.refundCount,
    gross: taka(x.gross),
    commission: taka(x.commission),
    doctorShare: taka(x.doctorShare),
    refunded: taka(x.refunded),
    gatewayFees: taka(x.gatewayFees),
  });
  return {
    from,
    to,
    currency: 'BDT',
    totals: out(total),
    doctors: [...byDoctor.values()].sort((a, b) => b.gross - a.gross).map((l) => ({ doctorId: l.doctorId, doctorName: l.doctorName, ...out(l) })),
    pendingRefunds: payments.filter((p) => p.status === 'REFUND_PENDING').length,
  };
}

export async function retryRefund(id: string): Promise<AdminPayment> {
  await wait(700);
  const p = payments.find((x) => x.id === id);
  if (!p) throw notFound('Payment');
  if (p.status !== 'REFUND_PENDING') throw new Error('This payment is not waiting for a refund');
  p.status = 'REFUNDED';
  p.refund = { ...p.refund!, refundedAt: new Date().toISOString(), error: null, attempts: 1 };
  log('payments.refund.retried', p.transactionId, `Refund of ৳${p.amount} sent`);
  return clone(p);
}
