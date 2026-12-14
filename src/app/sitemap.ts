import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { MetadataRoute } from 'next';

const BASE_URL = 'https://jee-practice.jee2027.workers.dev';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = await createClient();
  const admin = createAdminClient();

  const sitemap: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${BASE_URL}/tests`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/subjects/physics`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/subjects/chemistry`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/subjects/mathematics`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/books`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/pricing`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/login`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.3,
    },
  ];

  // Add all canonical subject chapters
  try {
    const { data: units } = await admin
      .from('units')
      .select('id, slug, name, subject_id, subjects!inner(slug)')
      .not('section', 'is', '')
      .order('subject_id', { ascending: true })
      .order('unit_number', { ascending: true });

    if (units) {
      for (const unit of units as any[]) {
        const subjectSlug = unit.subjects?.[0]?.slug ?? 'subjects';
        sitemap.push({
          url: `${BASE_URL}/subjects/${subjectSlug}/${unit.slug}`,
          lastModified: new Date(),
          changeFrequency: 'weekly',
          priority: 0.7,
        });
      }
    }
  } catch {
    // If DB not ready yet, static sitemap above still works
  }

  // Add PYQ test sets page
  sitemap.push({
    url: `${BASE_URL}/tests`,
    lastModified: new Date(),
    changeFrequency: 'daily',
    priority: 0.9,
  });

  return sitemap;
}
