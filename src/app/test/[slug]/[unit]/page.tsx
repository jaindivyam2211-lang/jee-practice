import Link from 'next/link';
import { getUnit } from '@/lib/unit';
import { startTest } from '../../actions';
import { MARKS_CORRECT, QUESTIONS_PER_TEST, SECONDS_PER_QUESTION } from '@/lib/scoring';
import { ArrowLeft, PlayCircle, Timer } from 'lucide-react';
import { getOwnedPacks, canTest } from '@/lib/access';
import Locked from '@/components/Locked';
import type { Metadata } from 'next';
import { pageMetadata, quizSchema, faqSchema, SITE_URL, type FaqPair } from '@/lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; unit: string }>;
}): Promise<Metadata> {
  const { slug, unit: unitSlug } = await params;
  try {
    const { subject, unit } = await getUnit(slug, unitSlug);
    return pageMetadata({
      title: `${unit.name} Mock Test | JEE Main 2027 ${subject.name}`,
      description: `Take a timed ${unit.name} chapter mock test for JEE Main 2027 ${subject.name} with random PYQ questions, answer key and instant marking.`,
      path: `/test/${slug}/${unitSlug}`,
    });
  } catch {
    return pageMetadata({
      title: 'Chapter Mock Test | JEE Main 2027 Practice',
      description: 'Take a timed JEE Main 2027 chapter mock test with random PYQ questions and instant marking.',
      path: `/test/${slug}/${unitSlug}`,
    });
  }
}

const TEST_FAQS: FaqPair[] = [
  {
    question: 'How many questions are in this chapter test?',
    answer: 'Chapter tests draw up to 20 random previous-year questions from the chapter pool and are timed at about 2 minutes 24 seconds per question.',
  },
  {
    question: 'Can I leave and resume this test?',
    answer: 'Yes. Answers save as you go, so you can leave and resume the same attempt from the Tests page before it expires.',
  },
];

export default async function StartTestPage({
  params,
}: {
  params: Promise<{ slug: string; unit: string }>;
}) {
  const { slug, unit: unitSlug } = await params;
  const { supabase, subject, unit } = await getUnit(slug, unitSlug);
  const { data } = await supabase.rpc('get_unit_content_summary');
  const available = (data ?? []).find((s: { unit_id: number }) => s.unit_id === unit.id)?.checked_questions_count ?? 0;
  const n = Math.min(Number(available), QUESTIONS_PER_TEST);
  const back = `/subjects/${slug}/${unitSlug}`;

  const { data: { user } } = await supabase.auth.getUser();
  const { data: open } = user
    ? await supabase.from('test_attempts').select('id')
        .eq('unit_id', unit.id).eq('test_kind', 'chapter').eq('status', 'in_progress')
        .gt('expires_at', new Date().toISOString()).limit(1).maybeSingle()
    : { data: null };

  // Chapter tests require a pack (PYQ or Full) unless this is a free unit.
  const owned = user ? await getOwnedPacks(user.id) : [];
  if (user && !canTest(owned, !!unit.is_free)) {
    return <Locked what="Chapter tests" need="any" signedIn back={back} />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={back} className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition-colors hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300">
        <ArrowLeft className="h-3.5 w-3.5" /> {unit.name}
      </Link>
      <header className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Chapter test</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{unit.name}</h1>
      </header>

      {n === 0 ? (
        <p className="text-slate-500">Questions for this unit are being added.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <dt className="text-slate-500 dark:text-slate-400">Questions</dt>
              <dd className="font-mono-nums mt-1 text-2xl font-semibold">{n}</dd>
            </div>
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <dt className="text-slate-500 dark:text-slate-400">Time</dt>
              <dd className="font-mono-nums mt-1 text-2xl font-semibold">{Math.round((n * SECONDS_PER_QUESTION) / 60)} min</dd>
            </div>
          </dl>
          <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-400">
            <li>Random questions from this chapter&apos;s PYQs.</li>
            <li>+{MARKS_CORRECT} for a correct answer, −1 for a wrong multiple-choice answer.</li>
            <li>Answers save as you go — you can leave and resume from Tests.</li>
          </ul>

          {open ? (
            <Link href={`/test/attempt/${open.id}`}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-emerald-600 hover:shadow-md">
              <PlayCircle className="h-4 w-4" /> Resume your test
            </Link>
          ) : (
            <form action={startTest}>
              <input type="hidden" name="unitId" value={unit.id} />
              <input type="hidden" name="back" value={back} />
              <button className="btn-primary px-5 py-2.5 text-sm">
                <Timer className="h-4 w-4" /> Start test
              </button>
            </form>
          )}
        </>
      )}

      <section aria-labelledby="chapter-test-faq-heading" className="space-y-3">
        <h2 id="chapter-test-faq-heading" className="text-xl font-semibold">Frequently asked questions</h2>
        {TEST_FAQS.map((f) => (
          <details key={f.question} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <summary className="cursor-pointer font-medium">{f.question}</summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.answer}</p>
          </details>
        ))}
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            faqSchema(TEST_FAQS),
            quizSchema({
              name: `${unit.name} Chapter Test — JEE Main 2027`,
              url: `${SITE_URL}/test/${slug}/${unitSlug}`,
              subject: subject.name,
              chapter: unit.name,
              numberOfQuestions: n || undefined,
              minutes: n ? Math.max(1, Math.round((n * SECONDS_PER_QUESTION) / 60)) : undefined,
            }),
          ]),
        }}
      />
    </div>
  );
}
