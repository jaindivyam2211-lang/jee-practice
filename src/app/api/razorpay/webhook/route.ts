import { createAdminClient } from '@/lib/supabase/admin';
import { markPaid, signatureMatches } from '@/lib/payments';
import { corsPreflight, jsonError, withSecurityHeaders } from '@/lib/security';

/** Handle CORS preflight for the webhook endpoint. */
export async function OPTIONS() {
  return corsPreflight();
}

/**
 * Razorpay webhook — backup for when a student pays but closes the tab.
 *
 * Security checks:
 *   1. HMAC-SHA256 signature verification (X-Razorpay-Signature)
 *   2. Idempotency: if order is already 'paid', return ok immediately
 *   3. Payment-id uniqueness: if this payment_id was already used for a
 *      *different* order_id, reject (prevents replay attacks)
 *   4. Amount verification: webhook amount must match stored order amount
 */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return jsonError('Webhook not configured', 500);

  const raw = await request.text();
  const given = request.headers.get('x-razorpay-signature') ?? '';
  if (!(await signatureMatches(secret, raw, given))) {
    return new Response('Bad signature', { status: 400, headers: { 'Access-Control-Allow-Origin': '*' } });
  }

  let event: {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number } } };
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return jsonError('Bad body', 400);
  }

  if (event.event !== 'payment.captured' && event.event !== 'order.paid') {
    return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*' } });
  }

  const p = event.payload?.payment?.entity;
  if (!p?.order_id || !p.id) {
    return jsonError('Missing payment entity', 400);
  }

  const admin = createAdminClient();

  // Idempotency: if this order is already paid, nothing to do.
  const { data: existing } = await admin
    .from('purchases')
    .select('status, razorpay_payment_id, amount_paise')
    .eq('razorpay_order_id', p.order_id)
    .maybeSingle();
  if (!existing) {
    return jsonError('Unknown order', 404);
  }
  if (existing.status === 'paid') {
    return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*' } });
  }

  // Payment-id uniqueness: reject if this payment_id was already used for a different order.
  const { data: dup } = await admin
    .from('purchases')
    .select('razorpay_order_id')
    .eq('razorpay_payment_id', p.id)
    .maybeSingle();
  if (dup && dup.razorpay_order_id !== p.order_id) {
    return jsonError('Payment already used for another order', 409);
  }

  // Amount verification.
  if (existing.amount_paise !== p.amount) {
    return jsonError('Amount mismatch', 400);
  }

  await markPaid(p.order_id, p.id);
  return withSecurityHeaders(new Response('ok'));
}
