'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getOwnedPacks } from '@/lib/access';
import { isPack, priceFor } from '@/lib/pricing';
import { markPaid, signatureMatches } from '@/lib/payments';

export async function createOrder(pack: string) {
  if (!isPack(pack)) return { ok: false as const, message: 'Unknown pack.' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, message: 'Log in first.' };

  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) return { ok: false as const, message: 'Payments are not set up yet.' };

  const owned = await getOwnedPacks(user.id);
  if (owned.includes(pack) || (pack === 'pyq' && owned.includes('full'))) {
    return { ok: false as const, message: 'You already have this pack.' };
  }
  const amount = priceFor(pack, owned); // always decided on the server

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${keyId}:${secret}`)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount, currency: 'INR', receipt: `p_${Date.now()}`, notes: { user_id: user.id, pack },
    }),
  });
  const order = await res.json().catch(() => null);
  if (!res.ok || !order?.id) {
    return { ok: false as const, message: `Could not start payment (${order?.error?.description ?? res.status}).` };
  }

  const admin = createAdminClient();
  const { error } = await admin.from('purchases').insert({
    user_id: user.id, pack, amount_paise: amount, razorpay_order_id: order.id,
  });
  if (error) return { ok: false as const, message: 'Could not start payment. Try again.' };

  return { ok: true as const, orderId: order.id as string, amount, keyId, email: user.email ?? '' };
}

export async function verifyPayment(input: { orderId: string; paymentId: string; signature: string }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!user || !secret) return { ok: false as const };
  const valid = await signatureMatches(secret, `${input.orderId}|${input.paymentId}`, input.signature);
  if (!valid) return { ok: false as const };

  // Idempotency: if already paid, return ok without reprocessing.
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('purchases')
    .select('status, user_id, amount_paise')
    .eq('razorpay_order_id', input.orderId)
    .maybeSingle();
  if (!existing) return { ok: false as const, message: 'Unknown order.' };
  if (existing.status === 'paid') {
    // Already paid — ensure it belongs to this user.
    if (existing.user_id !== user.id) return { ok: false as const, message: 'Order belongs to another user.' };
    return { ok: true as const };
  }
  // Verify user_id matches the order owner.
  if (existing.user_id !== user.id) return { ok: false as const, message: 'Order belongs to another user.' };

  await markPaid(input.orderId, input.paymentId, user.id);
  return { ok: true as const };
}
