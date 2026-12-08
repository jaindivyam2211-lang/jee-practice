import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseChecked(raw: string | undefined): boolean {
  const s = (raw ?? '').trim().toLowerCase();
  return s === 'yes' || s === 'true' || s === '1';
}

const SUBJECT_META: Record<string, { slug: string; name: string; description: string; order: number }> = {
  physics: {
    slug: 'physics',
    name: 'Physics',
    description: 'Mechanics, Electromagnetism, Optics, Modern Physics, and Experimental Skills (20 units).',
    order: 1,
  },
  chemistry: {
    slug: 'chemistry',
    name: 'Chemistry',
    description: 'Physical, Inorganic, and Organic Chemistry with equation and structure support (20 units).',
    order: 2,
  },
  mathematics: {
    slug: 'mathematics',
    name: 'Mathematics',
    description: 'Algebra, Calculus, Coordinate Geometry, Vectors & 3D, and Probability (14 units).',
    order: 3,
  },
  maths: {
    slug: 'mathematics',
    name: 'Mathematics',
    description: 'Algebra, Calculus, Coordinate Geometry, Vectors & 3D, and Probability (14 units).',
    order: 3,
  },
};

const CHAPTER_ALIASES: Record<string, string> = {
  'ray optics': 'optics',
};

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const subjectIdBySlug = new Map<string, number>();
  const unitIdByKey = new Map<string, number>();
  const topicIdByKey = new Map<string, number>();

  async function ensureSubject(rawSubject: string): Promise<number> {
    const key = rawSubject.trim().toLowerCase();
    const meta = SUBJECT_META[key] ?? {
      slug: slugify(rawSubject),
      name: rawSubject.trim(),
      description: '',
      order: 99,
    };

    const cached = subjectIdBySlug.get(meta.slug);
    if (cached) return cached;

    const { data, error } = await supabase
      .from('subjects')
      .upsert(
        {
          slug: meta.slug,
          name: meta.name,
          description: meta.description,
          display_order: meta.order,
        },
        { onConflict: 'slug' }
      )
      .select('id, slug')
      .single();

    if (error || !data) throw new Error(`Subject upsert failed (${rawSubject}): ${error?.message}`);
    subjectIdBySlug.set(meta.slug, data.id);
    return data.id;
  }

  async function resolveUnitId(subjectId: number, chapterName: string): Promise<number> {
    const normalized = chapterName.trim().toLowerCase();
    const mappedName = CHAPTER_ALIASES[normalized] ?? normalized;
    const unitSlug = slugify(mappedName);
    const cacheKey = `${subjectId}:${unitSlug}`;

    const cached = unitIdByKey.get(cacheKey);
    if (cached) return cached;

    const { data: existing } = await supabase
      .from('units')
      .select('id')
      .eq('subject_id', subjectId)
      .eq('slug', unitSlug)
      .maybeSingle();

    if (existing) {
      unitIdByKey.set(cacheKey, existing.id);
      return existing.id;
    }

    const { data: maxRow } = await supabase
      .from('units')
      .select('unit_number')
      .eq('subject_id', subjectId)
      .order('unit_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextNum = (maxRow?.unit_number ?? 0) + 1;
    const { data: created, error } = await supabase
      .from('units')
      .insert({
        subject_id: subjectId,
        unit_number: nextNum,
        slug: unitSlug,
        name: chapterName.trim(),
        section: '',
        description: '',
      })
      .select('id')
      .single();

    if (error || !created) throw new Error(`Unit insert failed (${chapterName}): ${error?.message}`);
    unitIdByKey.set(cacheKey, created.id);
    return created.id;
  }

  async function ensureTopicId(unitId: number, topicName: string): Promise<number> {
    const topicSlug = slugify(topicName);
    const cacheKey = `${unitId}:${topicSlug}`;

    const cached = topicIdByKey.get(cacheKey);
    if (cached) return cached;

    const { data: existing } = await supabase
      .from('topics')
      .select('id')
      .eq('unit_id', unitId)
      .eq('slug', topicSlug)
      .maybeSingle();

    if (existing) {
      topicIdByKey.set(cacheKey, existing.id);
      return existing.id;
    }

    const { data: maxRow } = await supabase
      .from('topics')
      .select('display_order')
      .eq('unit_id', unitId)
      .order('display_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: created, error } = await supabase
      .from('topics')
      .insert({
        unit_id: unitId,
        slug: topicSlug,
        name: topicName.trim(),
        display_order: (maxRow?.display_order ?? 0) + 1,
      })
      .select('id')
      .single();

    if (error || !created) throw new Error(`Topic insert failed (${topicName}): ${error?.message}`);
    topicIdByKey.set(cacheKey, created.id);
    return created.id;
  }

  function readCsv(filePath: string): Record<string, string>[] {
    if (!fs.existsSync(filePath)) return [];
    const content = fs.readFileSync(filePath, 'utf8');
    return parse(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
    }) as Record<string, string>[];
  }

  const customFile = process.argv[2];
  if (customFile) {
    const rows = readCsv(path.resolve(process.cwd(), customFile));
    let count = 0;
    for (const row of rows) {
      const subjectId = await ensureSubject(row.subject);
      const unitId = await resolveUnitId(subjectId, row.chapter);
      const topicId = await ensureTopicId(unitId, row.topic);
      const qType = (row.type ?? 'mcq').trim().toLowerCase() === 'numerical' ? 'numerical' : 'mcq';

      const { error } = await supabase.from('questions').upsert(
        {
          external_id: row.ID,
          topic_id: topicId,
          year_shift: row['year and shift'] ?? '',
          difficulty: row.difficulty || 'Medium',
          q_type: qType,
          question_text: row.question,
          option_a: row['option A'] ?? '',
          option_b: row['option B'] ?? '',
          option_c: row['option C'] ?? '',
          option_d: row['option D'] ?? '',
          answer: row.answer,
          solution: row.solution ?? '',
          diagram_url: row.diagram ?? '',
          checked: parseChecked(row.checked),
        },
        { onConflict: 'external_id' }
      );
      if (error) throw new Error(`Question ${row.ID}: ${error.message}`);
      count++;
    }
    console.log(`Imported ${count} questions from ${customFile}.`);
    return;
  }

  // 1. Syllabus (54 units)
  const syllabusRows = readCsv(path.join(process.cwd(), 'data', 'syllabus.csv'));
  let unitCount = 0;
  for (const row of syllabusRows) {
    const subjectId = await ensureSubject(row.subject);
    const unitNumber = Number(row.unit_number);
    const unitSlug = slugify(row.unit_name);
    const { data, error } = await supabase
      .from('units')
      .upsert(
        {
          subject_id: subjectId,
          unit_number: unitNumber,
          slug: unitSlug,
          name: row.unit_name,
          section: row.section ?? '',
          description: row.description ?? '',
        },
        { onConflict: 'subject_id,unit_number' }
      )
      .select('id')
      .single();

    if (error || !data) throw new Error(`Syllabus unit ${row.unit_name}: ${error?.message}`);
    unitIdByKey.set(`${subjectId}:${unitSlug}`, data.id);
    unitCount++;
  }

  // 2. Notes
  const noteRows = readCsv(path.join(process.cwd(), 'data', 'notes.csv'));
  let noteCount = 0;
  for (const row of noteRows) {
    const subjectId = await ensureSubject(row.subject);
    const unitId = await resolveUnitId(subjectId, row.chapter);
    const topicId = await ensureTopicId(unitId, row.topic);
    const noteSlug = slugify(row.title);
    const sourceKey = row.source_key || `${topicId}:${noteSlug}`;

    const { error } = await supabase.from('notes').upsert(
      {
        topic_id: topicId,
        title: row.title,
        slug: noteSlug,
        content_md: row.content,
        diagram_url: row.diagram ?? '',
        diagram_caption: row.diagram_caption ?? '',
        display_order: Number(row.display_order) || 1,
        checked: parseChecked(row.checked),
        source_key: sourceKey,
      },
      { onConflict: 'source_key' }
    );
    if (error) throw new Error(`Note ${row.title}: ${error.message}`);
    noteCount++;
  }

  // 3. Flashcards
  const fcRows = readCsv(path.join(process.cwd(), 'data', 'flashcards.csv'));
  let fcCount = 0;
  for (const row of fcRows) {
    const subjectId = await ensureSubject(row.subject);
    const unitId = await resolveUnitId(subjectId, row.chapter);
    const topicId = await ensureTopicId(unitId, row.topic);
    const sourceKey = row.source_key || `${topicId}:${slugify(row.front).slice(0, 48)}`;

    const { error } = await supabase.from('flashcards').upsert(
      {
        topic_id: topicId,
        front: row.front,
        back: row.back,
        diagram_url: row.diagram ?? '',
        display_order: Number(row.display_order) || 1,
        checked: parseChecked(row.checked),
        source_key: sourceKey,
      },
      { onConflict: 'source_key' }
    );
    if (error) throw new Error(`Flashcard ${sourceKey}: ${error.message}`);
    fcCount++;
  }

  // 4. Questions
  const qRows = readCsv(path.join(process.cwd(), 'data', 'questions.csv'));
  let qCount = 0;
  for (const row of qRows) {
    const subjectId = await ensureSubject(row.subject);
    const unitId = await resolveUnitId(subjectId, row.chapter);
    const topicId = await ensureTopicId(unitId, row.topic);
    const qType = (row.type ?? 'mcq').trim().toLowerCase() === 'numerical' ? 'numerical' : 'mcq';

    const { error } = await supabase.from('questions').upsert(
      {
        external_id: row.ID,
        topic_id: topicId,
        year_shift: row['year and shift'] ?? '',
        difficulty: row.difficulty || 'Medium',
        q_type: qType,
        question_text: row.question,
        option_a: row['option A'] ?? '',
        option_b: row['option B'] ?? '',
        option_c: row['option C'] ?? '',
        option_d: row['option D'] ?? '',
        answer: row.answer,
        solution: row.solution ?? '',
        diagram_url: row.diagram ?? '',
        checked: parseChecked(row.checked),
      },
      { onConflict: 'external_id' }
    );
    if (error) throw new Error(`Question ${row.ID}: ${error.message}`);
    qCount++;
  }

  console.log(
    `Seed complete: ${unitCount} syllabus units, ${noteCount} notes, ${fcCount} flashcards, ${qCount} questions.`
  );
}

main().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
