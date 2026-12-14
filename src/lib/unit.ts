import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function getUnit(slug: string, unitSlug: string) {
  const supabase = await createClient();
  const { data: subject, error } = await supabase
    .from('subjects').select('id, name').eq('slug', slug).maybeSingle();
  if (error) throw new Error(error.message);
  if (!subject) notFound();

  const { data: unitRow, error: unitError } = await supabase
    .from('units')
    .select('id, subject_id, unit_number, slug, name, section, description, is_free')
    .eq('subject_id', subject.id).eq('slug', unitSlug).maybeSingle();
  if (unitError) throw new Error(unitError.message);
  if (!unitRow) notFound();
  // payments.sql adds units.is_free; until it is run, treat every unit as locked.
  const unit = { ...unitRow, is_free: !!unitRow.is_free };

  const { data: topics, error: topicError } = await supabase
    .from('topics').select('id, name').eq('unit_id', unit.id).order('display_order');
  if (topicError) throw new Error(topicError.message);

  return { supabase, subject, unit, topics: topics ?? [] };
}

export const diagramSrc = (url: string) => (url ? (url.startsWith('/') ? url : `/${url}`) : '');
