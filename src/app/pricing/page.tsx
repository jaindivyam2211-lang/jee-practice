import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getOwnedPacks } from '@/lib/access';
import { PACKS, priceFor, rupees, type PackId } from '@/lib/pricing';
import { Check } from 'lucide-react';
import BuyButton from '@/components/BuyButtonClient';
import { pageMetadata, faqSchema, type FaqPair } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = pageMetadata({
  title: 'JEE Main 2027 Packs — PYQ ₹200 | Full ₹500',
  description:
    'One-time payment, no subscription. PYQ pack ₹200 — all 164 PYQ and mock papers. Full pack ₹500 — everything plus notes, flashcards, and famous books library.',
  path: '/pricing',
});

const PRICING_FAQS: FaqPair[] = [
  {
    question: 'What is included in the PYQ pack (₹200)?',
    answer: 'All 164 PYQ and mock papers, full results with answer keys, mistake notebook and analysis.',
  },
  {
    question: 'What is included in the Full pack (₹500)?',
    answer: 'Everything in the PYQ pack, plus long and short notes for every chapter, famous books library, and updates as new content is added.',
  },
  {
    question: 'Is there a subscription?',
    answer: 'No. It is a one-time payment with no subscription.',
  },
];

const INCLUDES: Record<PackId, string[]> = {
  pyq: ['All 164 PYQ and mock papers', 'Full results with answer keys', 'Mistake notebook and analysis'],
  full: ['Everything in the PYQ pack', 'Long and short notes for every chapter', 'Famous books library', 'Updates as new content is added'],
};

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const { paid } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const owned = user ? await getOwnedPacks(user.id) : [];

  return (
    <div className="space-y-8">
      <header className="max-w-2xl space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Plans</p>
        <h1 className="text-4xl font-semibold tracking-tight">Pricing</h1>
        <p className="text-slate-600 dark:text-slate-400">One-time payment, no subscription. Units marked free can be tried without paying.</p>
      </header>
      {paid && (
        <p role="status" className="rounded-lg border border-green-600 bg-green-50 p-3 text-green-800 dark:bg-green-950/40 dark:text-green-300">
          Payment received. Your pack is unlocked.
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {(['pyq', 'full'] as PackId[]).map((id) => {
          const has = owned.includes(id) || (id === 'pyq' && owned.includes('full'));
          const price = priceFor(id, owned);
          return (
            <section key={id} className={`spot flex flex-col gap-4 rounded-2xl border p-6 ${id === 'full' ? 'border-sky-300 dark:border-sky-800' : 'border-slate-200 dark:border-slate-800'}`}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-xl font-semibold">{PACKS[id].name}</h2>
                <p className="font-mono-nums text-2xl font-semibold">{rupees(price)}</p>
              </div>
              {id === 'full' && owned.includes('pyq') && (
                <p className="text-sm text-slate-500">Upgrade price: you already paid {rupees(PACKS.pyq.paise)} for the PYQ pack.</p>
              )}
              <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
                {INCLUDES[id].map((t) => (
                  <li key={t} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" /> {t}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-2">
                {has ? <p className="text-sm font-medium text-green-700 dark:text-green-400">You have this pack.</p>
                  : user ? <BuyButton pack={id} packName={PACKS[id].name} label={`Buy for ${rupees(price)}`} />
                  : <Link href="/login?next=/pricing" className="btn-primary px-5 py-2.5 text-sm">Log in to buy</Link>}
              </div>
            </section>
          );
        })}
      </div>
      <p className="text-sm text-slate-500">
        Payments are processed by Razorpay. See the <Link href="/refund" className="text-sky-700 hover:underline dark:text-sky-300">refund policy</Link>.
      </p>

      <section aria-labelledby="pricing-faq-heading" className="space-y-3">
        <h2 id="pricing-faq-heading" className="text-xl font-semibold">Frequently asked questions</h2>
        {PRICING_FAQS.map((f) => (
          <details key={f.question} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <summary className="cursor-pointer font-medium">{f.question}</summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.answer}</p>
          </details>
        ))}
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema(PRICING_FAQS)) }}
      />
    </div>
  );
}
