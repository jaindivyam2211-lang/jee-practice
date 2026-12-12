import { createAdminClient } from '@/lib/supabase/admin';
import { markPaid, signatureMatches } from '@/lib/payments';

// Backup for when a student pays but closes the tab before we confirm.
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return new Response('Webhook not configured', { status: 500 });

  const raw = await request.text();
  const given = request.headers.get('x-razorpay-signature') ?? '';
  if (!(await signatureMatches(secret, raw, given))) return new Response('Bad signature', { status: 400 });

  let event: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number } } } };
  try { event = JSON.parse(raw); } catch { return new Response('Bad body', { status: 400 }); }

  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    const p = event.payload?.payment?.entity;
    if (p?.order_id && p.id) {
      const admin = createAdminClient();
      const { data: row } = await admin.from('purchases')
        .select('amount_paise').eq('razorpay_order_id', p.order_id).maybeSingle();
      if (row && row.amount_paise === p.amount) await markPaid(p.order_id, p.id);
    }
  }
  return new Response('ok');
}
