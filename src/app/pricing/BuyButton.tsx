'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SITE } from '@/lib/site';
import { createOrder, verifyPayment } from './actions';

type Checkout = { open: () => void };
type CheckoutCtor = new (options: Record<string, unknown>) => Checkout;

function loadCheckout(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as unknown as { Razorpay?: CheckoutCtor }).Razorpay) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export default function BuyButton({ pack, label, packName }: { pack: string; label: string; packName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function buy() {
    setBusy(true); setMessage('');
    const order = await createOrder(pack);
    if (!order.ok) { setMessage(order.message); setBusy(false); return; }
    if (!(await loadCheckout())) { setMessage('Could not load the payment window. Check your connection.'); setBusy(false); return; }

    const Razorpay = (window as unknown as { Razorpay: CheckoutCtor }).Razorpay;
    new Razorpay({
      key: order.keyId, amount: order.amount, currency: 'INR', order_id: order.orderId,
      name: SITE.name, description: packName, prefill: { email: order.email },
      theme: { color: '#0284c7' },
      handler: async (r: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
        const v = await verifyPayment({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature });
        if (v.ok) { router.push('/pricing?paid=1'); router.refresh(); return; }
        setMessage(`We received your payment but could not confirm it yet. Wait a minute and refresh. If it still does not unlock, email ${SITE.email} with payment ID ${r.razorpay_payment_id}.`);
        setBusy(false);
      },
      modal: { ondismiss: () => setBusy(false) },
    }).open();
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={buy} disabled={busy}
        className="rounded bg-sky-600 px-5 py-2 text-white disabled:opacity-60">{busy ? 'Please wait' : label}</button>
      {message && <p role="alert" className="text-sm text-red-600">{message}</p>}
    </div>
  );
}
