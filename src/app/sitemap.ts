import { createAdminClient } from '@/lib/supabase/admin';
import { SITE_URL } from '@/lib/seo';
import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

const STATIC_ROUTES: Array<Omit<MetadataRoute.Sitemap[number], 'url' | 'lastModified'> & { path: string }> = [
  { path: '/', changeFrequency: 'weekly', priority: 1 },
  { path: '/tests', changeFrequency: 'daily', priority: 0.9 },
  { path: '/subjects/physics', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/subjects/chemistry', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/subjects/mathematics', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/books', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/pricing', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/terms', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/privacy', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/refund', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/shipping', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/contact', changeFrequency: 'monthly', priority: 0.4 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const byUrl = new Map<string, MetadataRoute.Sitemap[number]>();
  const add = (path: string, priority: number, changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']) => {
    const url = `${SITE_URL}${path}`;
    if (!byUrl.has(url)) byUrl.set(url, { url, lastModified: now, changeFrequency, priority });
  };

  for (const r of STATIC_ROUTES) add(r.path, r.priority ?? 0.5, r.changeFrequency ?? 'monthly');

  try {
    const admin = createAdminClient();

    const [{ data: units }, { data: sums }] = await Promise.all([
      admin
        .from('units')
        .select('id, slug, subject_id, subjects!inner(slug)')
        .neq('section', '')
        .order('subject_id', { ascending: true })
        .order('unit_number', { ascending: true }),
      admin.rpc('get_unit_content_summary'),
    ]);

    const summaryByUnit = new Map(
      ((sums ?? []) as Array<{
        unit_id: number;
        checked_notes_count: number;
        checked_questions_count: number;
      }>).map((s) => [s.unit_id, s]),
    );

    for (const unit of (units ?? []) as any[]) {
      const rel = unit.subjects;
      const subjectSlug: string | undefined = Array.isArray(rel) ? rel[0]?.slug : rel?.slug;
      if (!subjectSlug || !unit.slug) continue;
      const summary = summaryByUnit.get(unit.id as number);

      add(`/subjects/${subjectSlug}/${unit.slug}`, 0.7, 'weekly');
      if (summary && Number(summary.checked_notes_count) > 0) {
        add(`/subjects/${subjectSlug}/${unit.slug}/notes`, 0.6, 'weekly');
      }
      if (summary && Number(summary.checked_questions_count) > 0) {
        add(`/test/${subjectSlug}/${unit.slug}`, 0.7, 'weekly');
      }
    }
  } catch {
    // Static routes above still produce a valid sitemap if the DB is unreachable.
  }

  return [...byUrl.values()];
}
