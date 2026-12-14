import Link from 'next/link';
import { getUnit } from '@/lib/unit';
import { chapterLinks } from '@/lib/library';
import { getOwnedPacks, canStudy, canTest } from '@/lib/access';
import { ArrowLeft, ArrowUpRight, BookOpen, ListChecks, PencilRuler } from 'lucide-react';
import type { Metadata } from 'next';
import { pageMetadata, quizSchema, SITE_URL } from '@/lib/seo';
import { QUESTIONS_PER_TEST, SECONDS_PER_QUESTION } from '@/lib/scoring';

export async function generateMetadata({ params }: { params: Promise<{ slug: string; unit: string }> }): Promise<Metadata> {
  const { slug, unit: unitSlug } = await params;
  const { subject, unit } = await getUnit(slug, unitSlug);
  if (!subject || !unit) return { title: 'Chapter Not Found' };
  return pageMetadata({
    title: `${unit.name} Mock Test | JEE Main 2027 ${subject.name}`,
    description: `Practice ${unit.name} MCQs for JEE Main 2027 with a timed chapter test, answer key, worked solutions where available, and mistake tracking.`,
    path: `/subjects/${slug}/${unit.slug}`,
  });
}

export default async function UnitPage({
  params,
}: {
  params: Promise<{ slug: string; unit: string }>;
}) {
  const { slug, unit: unitSlug } = await params;
  const { supabase, subject, unit, topics } = await getUnit(slug, unitSlug);
  const { data: sums } = await supabase.rpc('get_unit_content_summary');
  const row = (sums ?? []).find((x: { unit_id: number }) => x.unit_id === unit.id);
  const noteCount = Number(row?.checked_notes_count ?? 0);
  const questionCount = Number(row?.checked_questions_count ?? 0);

  const { data: { user } } = await supabase.auth.getUser();
  // Pack gating: notes need the Full pack; tests need any pack. Free units stay open to everyone.
  const owned = user ? await getOwnedPacks(user.id) : [];
  const study = canStudy(owned, !!unit.is_free);
  const test = canTest(owned, !!unit.is_free);
  const base = `/subjects/${slug}/${unitSlug}`;
  const lock = (ok: boolean) => (ok ? '' : ' (locked)');
  const res = chapterLinks(subject.name, unit.section ?? '');

  return (
    <div className="space-y-8">
      <Link href={`/subjects/${slug}`} className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition-colors hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300">
        <ArrowLeft className="h-3.5 w-3.5" /> {subject.name}
      </Link>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-7">
          <header className="space-y-2 border-b border-slate-200 pb-6 dark:border-slate-800">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              {unit.section || 'Chapter'}
            </p>
            <h1 className="text-4xl font-semibold tracking-tight">{unit.name}</h1>
            {unit.is_free && (
              <p className="inline-block rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-950/60 dark:text-green-300">
                Free unit
              </p>
            )}
            <p className="max-w-2xl leading-relaxed text-slate-600 dark:text-slate-400">{unit.description}</p>
          </header>

          <div className="flex flex-wrap gap-3">
            {noteCount > 0 && (
              <Link href={`${base}/notes`} className="btn-primary px-5 py-2.5 text-sm">
                <BookOpen className="h-4 w-4" /> Read notes{lock(study)}
              </Link>
            )}
            {questionCount > 0 && (
              <Link href={`/test/${slug}/${unitSlug}`}
                className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-5 py-2.5 text-sm font-medium transition-colors hover:border-sky-500 hover:text-sky-800 dark:border-slate-700 dark:hover:border-sky-600 dark:hover:text-sky-300">
                <PencilRuler className="h-4 w-4" /> Take a chapter test{lock(test)}
              </Link>
            )}
          </div>

          {topics?.length ? (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-medium uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                <ListChecks className="h-4 w-4" /> Topics in this chapter
              </h2>
              <ul className="flex flex-wrap gap-2">
                {topics.map((t) => (
                  <li key={t.id} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900">
                    {t.name}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="spot rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold">External chapter notes</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Handwritten class notes and formula sheets collected via JEE Archive. Opens in Google Drive.
            </p>
            {study ? (
            <div className="mt-4 space-y-2">
              <a href={res.long.url} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm transition-colors hover:border-sky-400 hover:bg-sky-50 dark:border-slate-800 dark:hover:border-sky-700 dark:hover:bg-sky-950/40">
                <span className="min-w-0">
                  <span className="block font-medium">Long Notes</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{res.long.label}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
              </a>
              <a href={res.short.url} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm transition-colors hover:border-sky-400 hover:bg-sky-50 dark:border-slate-800 dark:hover:border-sky-700 dark:hover:bg-sky-950/40">
                <span className="min-w-0">
                  <span className="block font-medium">Short Notes</span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{res.short.label}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
              </a>
            </div>
            ) : (
              <div className="mt-4 space-y-2">
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Long and short notes for this chapter unlock with the Full pack (₹500).
                </p>
                <Link href="/pricing" className="inline-flex rounded bg-sky-600 px-4 py-2 text-sm text-white">See pricing</Link>
              </div>
            )}
          </div>
        </aside>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(
              quizSchema({
                name: `${unit.name} Chapter Test — JEE Main 2027`,
                url: `${SITE_URL}${base}`,
                subject: subject.name,
                chapter: unit.name,
                numberOfQuestions: Math.min(questionCount, QUESTIONS_PER_TEST) || undefined,
                minutes: Math.max(1, Math.round((Math.min(questionCount, QUESTIONS_PER_TEST) * SECONDS_PER_QUESTION) / 60)),
              }),
            ),
          }}
        />
      </div>
    </div>
  );
}
