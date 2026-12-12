import Link from 'next/link';
import { getUnit } from '@/lib/unit';
import { createAdminClient } from '@/lib/supabase/admin';
import Locked from '@/components/Locked';
import FlashcardDeck from './FlashcardDeck';

export default async function FlashcardsPage({
  params,
}: {
  params: Promise<{ slug: string; unit: string }>;
}) {
  const { slug, unit: unitSlug } = await params;
  const { supabase, unit, topics } = await getUnit(slug, unitSlug);

  const { data: { user } } = await supabase.auth.getUser();
  // Trial unlock (owner request): any signed-in user can use flashcards; anon only on free units.
  if (!user && !unit.is_free) {
    return <Locked what="Flashcards" need="full" signedIn={false} back={`/subjects/${slug}/${unitSlug}`} />;
  }

  const admin = createAdminClient();
  const { data: cards, error } = await admin
    .from('flashcards').select('id, front, back')
    .in('topic_id', topics.map((t) => t.id)).eq('checked', true).order('display_order');
  if (error) throw new Error(error.message);

  let revise: number[] = [];
  if (user && cards?.length) {
    const { data } = await supabase.from('flashcard_progress')
      .select('flashcard_id').eq('user_id', user.id).eq('needs_revision', true)
      .in('flashcard_id', cards.map((c) => c.id));
    revise = (data ?? []).map((r) => r.flashcard_id);
  }

  return (
    <div className="max-w-xl space-y-6">
      <Link href={`/subjects/${slug}/${unitSlug}`} className="text-sm text-sky-600 dark:text-sky-400">
        Back to {unit.name}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">{unit.name}: flashcards</h1>
      {cards?.length ? (
        <FlashcardDeck cards={cards} signedIn={!!user} initialRevise={revise} />
      ) : (
        <p className="text-slate-500">Flashcards for this unit are coming soon.</p>
      )}
    </div>
  );
}
