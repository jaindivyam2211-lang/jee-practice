import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getOwnedPacks } from '@/lib/access';
import { PACKS, priceFor, rupees, type PackId } from '@/lib/pricing';
import BuyButton from './BuyButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Pricing' };

const INCLUDES: Record<PackId, string[]> = {
  pyq: ['Randomized PYQ tests for every unit', 'Full results with solutions', 'Mistake notebook and analysis'],
  full: ['Everything in the PYQ pack', 'Short notes for every unit', 'Flashcards for every unit', 'Updates as new content is added'],
};

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const { paid } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const owned = user ? await getOwnedPacks(user.id) : [];

  return (
    <div className="max-w-2xl space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Pricing</h1>
        <p className="text-slate-600 dark:text-slate-400">One-time payment, no subscription. Units marked free can be tried without paying.</p>
      </div>
      {paid && <p role="status" className="rounded border border-green-600 p-3 text-green-700 dark:text-green-400">Payment received. Your pack is unlocked.</p>}

      {(['pyq', 'full'] as PackId[]).map((id) => {
        const has = owned.includes(id) || (id === 'pyq' && owned.includes('full'));
        const price = priceFor(id, owned);
        return (
          <section key={id} className="space-y-3 rounded border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex items-baseline justify-between">
              <h2 className="text-xl font-semibold">{PACKS[id].name}</h2>
              <p className="text-2xl font-semibold tabular-nums">{rupees(price)}</p>
            </div>
            {id === 'full' && owned.includes('pyq') && (
              <p className="text-sm text-slate-500">Upgrade price: you already paid {rupees(PACKS.pyq.paise)} for the PYQ pack.</p>
            )}
            <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-400">
              {INCLUDES[id].map((t) => <li key={t}>{t}</li>)}
            </ul>
            {has ? <p className="text-sm font-medium text-green-700 dark:text-green-400">You have this pack.</p>
              : user ? <BuyButton pack={id} packName={PACKS[id].name} label={`Buy for ${rupees(price)}`} />
              : <Link href="/login?next=/pricing" className="inline-block rounded bg-sky-600 px-5 py-2 text-white">Log in to buy</Link>}
          </section>
        );
      })}
      <p className="text-sm text-slate-500">
        Payments are processed by Razorpay. See the <Link href="/refund" className="text-sky-600 dark:text-sky-400">refund policy</Link>.
      </p>
    </div>
  );
}
