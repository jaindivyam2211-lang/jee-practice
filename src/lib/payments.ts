import { createAdminClient } from '@/lib/supabase/admin';

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function signatureMatches(secret: string, message: string, given: string) {
  return safeEqual(await hmacHex(secret, message), (given || '').toLowerCase());
}

/** Marks an order paid. Safe to call twice (checkout and webhook both call it). */
export async function markPaid(orderId: string, paymentId: string, userId?: string) {
  const admin = createAdminClient();
  let q = admin.from('purchases').update({
    status: 'paid', razorpay_payment_id: paymentId, paid_at: new Date().toISOString(),
  }).eq('razorpay_order_id', orderId).eq('status', 'created');
  if (userId) q = q.eq('user_id', userId);
  const { error } = await q;
  if (error) throw new Error(`Could not record payment: ${error.message}`);
}
