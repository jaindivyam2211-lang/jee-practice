import Link from 'next/link';
import { getUnit } from '@/lib/unit';
import { chapterLinks } from '@/lib/library';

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
  const cardCount = Number(row?.checked_flashcards_count ?? 0);
  const questionCount = Number(row?.checked_questions_count ?? 0);

  const { data: { user } } = await supabase.auth.getUser();
  // Trial unlock: signed-in users get study+test access; anon only on free units.
  const study = !!user || !!unit.is_free;
  const test = study;
  const base = `/subjects/${slug}/${unitSlug}`;
  const lock = (ok: boolean) => (ok ? '' : ' (locked)');
  const res = chapterLinks(subject.name, unit.section ?? '');

  return (
    <div className="max-w-2xl space-y-6">
      <Link href={`/subjects/${slug}`} className="text-sm text-sky-600 dark:text-sky-400">
        Back to {subject.name}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">{unit.name}</h1>
      {unit.is_free && <p className="text-sm text-green-700 dark:text-green-400">Free unit</p>}
      <p className="leading-relaxed text-slate-600 dark:text-slate-400">{unit.description}</p>
      <div className="flex flex-wrap gap-3">
        {noteCount > 0 && <Link href={`${base}/notes`} className="rounded bg-sky-600 px-4 py-2 text-white">Read notes{lock(study)}</Link>}
        {cardCount > 0 && <Link href={`${base}/flashcards`} className="rounded border border-slate-300 px-4 py-2 dark:border-slate-700">Flashcards ({cardCount}){lock(study)}</Link>}
        {questionCount > 0 && <Link href={`/test/${slug}/${unitSlug}`} className="rounded border border-slate-300 px-4 py-2 dark:border-slate-700">Take a test{lock(test)}</Link>}
      </div>
      <div className="space-y-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="text-sm font-medium">External notes for this chapter</h2>
        <div className="flex flex-wrap gap-2">
          <a href={res.long.url} target="_blank" rel="noopener noreferrer" className="rounded border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
            Long Notes — {res.long.label}
          </a>
          <a href={res.short.url} target="_blank" rel="noopener noreferrer" className="rounded border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">
            Short Notes — {res.short.label}
          </a>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">Handwritten / class notes collected via JEE Archive; open in Google Drive.</p>
      </div>
      {topics?.length ? (
        <ul className="list-disc space-y-1 pl-5">
          {topics.map((t) => <li key={t.id}>{t.name}</li>)}
        </ul>
      ) : null}
    </div>
  );
}
