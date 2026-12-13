import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { chapterLinks } from '@/lib/library';

type Unit = { id: number; unit_number: number; slug: string; name: string; section: string };
type Summary = {
  unit_id: number;
  checked_notes_count: number;
  checked_flashcards_count: number;
  checked_questions_count: number;
};

export default async function SubjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: subject, error } = await supabase
    .from('subjects').select('id, name').eq('slug', slug).maybeSingle();
  if (error) throw new Error(error.message);
  if (!subject) notFound();

  const [units, summary] = await Promise.all([
    supabase.from('units').select('id, unit_number, slug, name, section')
      .eq('subject_id', subject.id).order('unit_number'),
    supabase.rpc('get_unit_content_summary'),
  ]);
  if (units.error) throw new Error(units.error.message);
  if (summary.error) throw new Error(summary.error.message);

  const ready = new Set(
    ((summary.data ?? []) as Summary[])
      .filter((s) => s.checked_notes_count + s.checked_flashcards_count + s.checked_questions_count > 0)
      .map((s) => s.unit_id)
  );
  const sections = new Map<string, Unit[]>();
  for (const u of (units.data ?? []) as Unit[]) {
    sections.set(u.section, [...(sections.get(u.section) ?? []), u]);
  }

  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-3xl font-semibold tracking-tight">{subject.name}</h1>
      {[...sections].map(([section, list]) => (
        <section key={section}>
          <h2 className="mb-2 text-sm font-medium text-slate-500 dark:text-slate-400">{section}</h2>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {list.map((u) => {
              const res = chapterLinks(subject.name, u.section);
              return (
                <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3">
                  <Link href={`/subjects/${slug}/${u.slug}`}
                    className="flex min-w-0 flex-1 items-baseline gap-4 hover:text-sky-600 dark:hover:text-sky-400">
                    <span className="w-6 shrink-0 text-sm tabular-nums text-slate-500">{u.unit_number}</span>
                    <span className="flex-1">{u.name}</span>
                    {!ready.has(u.id) && <span className="shrink-0 text-xs text-slate-500">Coming soon</span>}
                  </Link>
                  <span className="flex shrink-0 gap-1.5">
                    <a href={res.long.url} target="_blank" rel="noopener noreferrer" title={`Long notes: ${res.long.label}`}
                      className="rounded-full border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-sky-500 hover:text-sky-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-sky-300">
                      Long Notes
                    </a>
                    <a href={res.short.url} target="_blank" rel="noopener noreferrer" title={`Short notes: ${res.short.label}`}
                      className="rounded-full border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-sky-500 hover:text-sky-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-sky-300">
                      Short Notes
                    </a>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
