import Link from 'next/link';
import Markdown from '@/components/Markdown';
import { getUnit, diagramSrc } from '@/lib/unit';
import { createAdminClient } from '@/lib/supabase/admin';
import Locked from '@/components/Locked';

export default async function NotesPage({
  params,
}: {
  params: Promise<{ slug: string; unit: string }>;
}) {
  const { slug, unit: unitSlug } = await params;
  const { supabase, unit, topics } = await getUnit(slug, unitSlug);

  const { data: { user } } = await supabase.auth.getUser();
  // Trial unlock (owner request): any signed-in user can read notes; anon only on free units.
  if (!user && !unit.is_free) {
    return <Locked what="Notes" need="full" signedIn={false} back={`/subjects/${slug}/${unitSlug}`} />;
  }

  const admin = createAdminClient();
  const { data: notes, error } = await admin
    .from('notes').select('id, topic_id, title, content_md, diagram_url, diagram_caption')
    .in('topic_id', topics.map((t) => t.id)).eq('checked', true).order('display_order');
  if (error) throw new Error(error.message);

  return (
    <div className="max-w-2xl space-y-8">
      <Link href={`/subjects/${slug}/${unitSlug}`} className="text-sm text-sky-600 dark:text-sky-400">
        Back to {unit.name}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight">{unit.name}: notes</h1>
      {!notes?.length && <p className="text-slate-500">Notes for this unit are coming soon.</p>}
      {topics.map((t) => {
        const list = (notes ?? []).filter((n) => n.topic_id === t.id);
        if (!list.length) return null;
        return (
          <section key={t.id} className="space-y-6">
            <h2 className="border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">
              {t.name}
            </h2>
            {list.map((n) => (
              <article key={n.id} className="space-y-3">
                <h3 className="font-medium">{n.title}</h3>
                <Markdown>{n.content_md}</Markdown>
                {n.diagram_url && (
                  <figure>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={diagramSrc(n.diagram_url)} alt={n.diagram_caption || n.title}
                      className="max-w-full rounded bg-white p-2" />
                    {n.diagram_caption && (
                      <figcaption className="mt-1 text-sm text-slate-500">{n.diagram_caption}</figcaption>
                    )}
                  </figure>
                )}
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}
