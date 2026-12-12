# Payments setup (Razorpay)

Two packs: PYQ pack (Rs 200, tests) and Full pack (Rs 500, notes, flashcards, tests).
Someone who owns the PYQ pack pays Rs 300 to upgrade. Change prices in `src/lib/pricing.ts`.

## 1. Database (once)
Supabase > SQL Editor > paste all of `supabase/payments.sql` > Run.
Then choose free units, for example:
`UPDATE public.units SET is_free = true WHERE slug = 'current-electricity';`
This also locks notes and flashcards in the database itself.

## 2. Test keys on your computer
Razorpay Dashboard: switch to **Test mode** > Account & Settings > API Keys > Generate.
Add to `.env.local` (never share these):
```
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=any-long-random-text-you-invent
```
Restart `npm run dev`, log in, open /pricing, buy a pack.
Test card: 4111 1111 1111 1111, any future date, any CVV (Razorpay's test-card page lists more).

## 3. Webhook (backup if a student closes the tab after paying)
Razorpay > Settings > Webhooks > Add. URL: `https://YOUR-LIVE-ADDRESS/api/razorpay/webhook`
Secret: the same text as RAZORPAY_WEBHOOK_SECRET. Events: payment.captured and order.paid.
(The webhook needs the live site, so test it after deploying.)

## 4. Live site, test mode first
```
npx wrangler secret put RAZORPAY_KEY_ID
npx wrangler secret put RAZORPAY_KEY_SECRET
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET
npm run deploy
```
Buy a pack on the live site with test keys. Check Supabase > purchases shows status `paid`.

## 5. Go live
Switch Razorpay to Live mode, generate live keys and a live webhook (live mode has its own).
Re-run the three `wrangler secret put` commands with the live values, then `npm run deploy`.
Make one real Rs 200 payment yourself, then refund it from the Razorpay dashboard.
