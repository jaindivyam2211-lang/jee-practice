import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { chapterLinks } from '@/lib/library';
import { ArrowUpRight } from 'lucide-react';
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { getOwnedPacks, canStudy } from '@/lib/access';

type Unit = { id: number; unit_number: number; slug: string; name: string; section: string; is_free?: boolean };
type Summary = {
  unit_id: number;
  checked_notes_count: number;
  checked_flashcards_count: number;
  checked_questions_count: number;
};

const BLURB: Record<string, string> = {
  Physics: 'Mechanics, electrodynamics, optics and modern physics — chapter tests plus full PYQ papers.',
  Chemistry: 'Physical, inorganic and organic chemistry — chapter tests plus full PYQ papers.',
  Mathematics: 'Algebra, calculus, coordinate geometry, vectors and probability — chapter tests plus full PYQ papers.',
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: subject } = await supabase
    .from('subjects').select('id, name').eq('slug', slug).maybeSingle();
  if (!subject) return { title: 'Subject Not Found' };
  return pageMetadata({
    title: `${subject.name} Chapter Tests | JEE Main 2027`,
    description: BLURB[subject.name] ?? `Chapter notes and practice for JEE Main 2027 ${subject.name}.`,
    path: `/subjects/${slug}`,
  });
}

export default async function SubjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: subject, error } = await supabase
    .from('subjects').select('id, name').eq('slug', slug).maybeSingle();
  if (error) throw new Error(error.message);
  if (!subject) notFound();

  const [units, summary] = await Promise.all([
    supabase.from('units').select('id, unit_number, slug, name, section, is_free')
      .eq('subject_id', subject.id).order('unit_number'),
    supabase.rpc('get_unit_content_summary'),
  ]);
  if (units.error) throw new Error(units.error.message);
  if (summary.error) throw new Error(summary.error.message);

  const counts = new Map(
    ((summary.data ?? []) as Summary[]).map((s) => [s.unit_id, s])
  );

  // External Long/Short Notes links are Full-pack content (or free units only).
  const { data: { user } } = await supabase.auth.getUser();
  const owned = user ? await getOwnedPacks(user.id) : [];
  // Show only canonical syllabus chapters that actually have content. Legacy
  // CSV units (blank `section`, "General", "PYQ") stay in the DB for topic
  // mapping but are not chapters a student should browse.
  const ready = (u: Unit) => {
    if (!u.section.trim()) return false;
    const s = counts.get(u.id);
    return !!s && s.checked_notes_count + s.checked_questions_count > 0;
  };

  const sections = new Map<string, Unit[]>();
  for (const u of (units.data ?? []) as Unit[]) {
    if (!ready(u)) continue;
    sections.set(u.section, [...(sections.get(u.section) ?? []), u]);
  }
  const visible = [...sections.values()].flat();
  const withTests = visible.filter((u) => (counts.get(u.id)?.checked_questions_count ?? 0) > 0).length;

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Subject</p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight">{subject.name}</h1>
          <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-400">
            {BLURB[subject.name] ?? 'Chapter notes and practice for the JEE Main 2027 syllabus.'}
          </p>
        </div>
        <dl className="flex gap-8 text-sm">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Chapters</dt>
            <dd className="font-mono-nums text-2xl font-semibold">{visible.length}</dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Chapter tests</dt>
            <dd className="font-mono-nums text-2xl font-semibold">{withTests}</dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Full papers</dt>
            <dd className="text-sm font-medium">
              <Link href="/tests" className="text-sky-700 hover:underline dark:text-sky-300">Open Tests →</Link>
            </dd>
          </div>
        </dl>
      </header>

      <div className="columns-1 gap-x-12 md:columns-2">
        {[...sections].map(([section, list]) => (
          <section key={section} className="mb-9 break-inside-avoid">
            <h2 className="mb-2 flex items-baseline justify-between gap-3 border-b border-slate-200 pb-1.5 text-xs font-medium uppercase tracking-[0.14em] text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>{section}</span>
              <span className="font-mono-nums normal-case tracking-normal">{list.length}</span>
            </h2>
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {list.map((u) => {
                const res = chapterLinks(subject.name, u.section);
                return (
                  <li key={u.id} className="group flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
                    <Link
                      href={`/subjects/${slug}/${u.slug}`}
                      className="flex min-w-0 flex-1 items-baseline gap-4 py-0.5 transition-colors hover:text-sky-700 dark:hover:text-sky-300"
                    >
                      <span className="w-6 shrink-0 font-mono-nums text-xs text-slate-400">{u.unit_number}</span>
                      <span className="flex-1 leading-snug">{u.name}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100" />
                    </Link>
                    {canStudy(owned, !!u.is_free) && (
                    <span className="flex shrink-0 gap-1.5">
                      <a href={res.long.url} target="_blank" rel="noopener noreferrer" title={`Long notes: ${res.long.label}`}
                        className="rounded-full border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-sky-500 hover:bg-sky-50 hover:text-sky-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-sky-950/50 dark:hover:text-sky-300">
                        Long Notes
                      </a>
                      <a href={res.short.url} target="_blank" rel="noopener noreferrer" title={`Short notes: ${res.short.label}`}
                        className="rounded-full border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-sky-500 hover:bg-sky-50 hover:text-sky-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-sky-950/50 dark:hover:text-sky-300">
                        Short Notes
                      </a>
                    </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {!visible.length && (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-slate-500 dark:border-slate-700">
          Content for this subject is being added. Full PYQ papers are available under Tests.
        </p>
      )}
    </div>
  );
}
