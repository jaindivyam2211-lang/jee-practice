import Link from 'next/link';
import { getUnit } from '@/lib/unit';
import { startTest } from '../../actions';
import { MARKS_CORRECT, QUESTIONS_PER_TEST, SECONDS_PER_QUESTION } from '@/lib/scoring';

export default async function StartTestPage({
  params,
}: {
  params: Promise<{ slug: string; unit: string }>;
}) {
  const { slug, unit: unitSlug } = await params;
  const { supabase, unit } = await getUnit(slug, unitSlug);
  const { data } = await supabase.rpc('get_unit_content_summary');
  const available = (data ?? []).find((s: { unit_id: number }) => s.unit_id === unit.id)?.checked_questions_count ?? 0;
  const n = Math.min(Number(available), QUESTIONS_PER_TEST);
  const back = `/subjects/${slug}/${unitSlug}`;

  return (
    <div className="max-w-xl space-y-5">
      <Link href={back} className="text-sm text-sky-600 dark:text-sky-400">Back to {unit.name}</Link>
      <h1 className="text-3xl font-semibold tracking-tight">{unit.name}: test</h1>
      {n === 0 ? (
        <p className="text-slate-500">Questions for this unit are coming soon.</p>
      ) : (
        <>
          <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-400">
            <li>{n} random questions, {Math.round((n * SECONDS_PER_QUESTION) / 60)} minutes</li>
            <li>+{MARKS_CORRECT} for a correct answer, −1 for a wrong multiple-choice answer</li>
            <li>Your answers are saved as you go. If you refresh, the timer keeps running.</li>
          </ul>
          <form action={startTest}>
            <input type="hidden" name="unitId" value={unit.id} />
            <input type="hidden" name="back" value={back} />
            <button className="rounded bg-sky-600 px-5 py-2 text-white">Start test</button>
          </form>
        </>
      )}
    </div>
  );
}
