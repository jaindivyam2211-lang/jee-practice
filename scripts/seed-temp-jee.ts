/**
 * Import temp_jee_repo JEE Main shifts into the existing mock-test schema.
 *
 * Source: temp_jee_repo/configs/jee.json filtered to category === "JEE Main".
 * Each entry's `path` JSON (India/undergraduate/JEEMains/*.json) becomes one
 * shift test, grouped by year_shift = "PYQ: Jee Main <year> <Month> <day><ord>
 * <Morning|Evening> Shift" (matches /tests SET_RULE + chronological sort).
 *
 * Field mapping (per question):
 *   question_number -> external_id suffix (IMPORT-<entry.id>-<n>)
 *   question_text   -> question_text ($...$/$$...$$ kept for KaTeX; local
 *                      asset images rewritten to /question-images/<id>/... and
 *                      copied; parens in external image URLs %-encoded so
 *                      markdown image syntax does not break)
 *   options.a..d    -> option_a..d
 *   correct_answer  -> answer (upper-cased letter)
 *   subject         -> topic->unit->subject chain (topic used as chapter when
 *                      present); null subject inferred by block
 *                      (1-25 Mathematics, 26-50 Physics, 51-75 Chemistry —
 *                      verified against the sibling files)
 *   explanation     -> solution
 *   difficulty      -> difficulty (default Medium)
 *   q_type          -> mcq when options present, else numerical
 *   checked         -> true only when scorable (valid letter + 4 options)
 *
 * Usage:  npx tsx scripts/seed-temp-jee.ts [--dry-run] [--only <entry-id-prefix>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

const slugify = (v: string) =>
  v.toLowerCase().trim().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function ordinalSuffix(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][Math.min(day % 10, 4)] ?? 'th';
}

interface TempQuestion {
  question_number: number;
  subject?: string | null;
  topic?: string | null;
  question_text: string;
  options?: Record<string, string> | null;
  correct_answer?: string;
  explanation?: string | null;
  difficulty?: string;
}
interface TempEntry {
  id: string; category?: string; year?: number; session?: string;
  date?: string; shift?: number | string; title?: string; path: string;
}

const SUBJECT_META: Record<string, { slug: string; name: string; order: number }> = {
  physics: { slug: 'physics', name: 'Physics', order: 1 },
  chemistry: { slug: 'chemistry', name: 'Chemistry', order: 2 },
  mathematics: { slug: 'mathematics', name: 'Mathematics', order: 3 },
  maths: { slug: 'mathematics', name: 'Mathematics', order: 3 },
};

function inferSubject(q: TempQuestion): string {
  if (q.subject?.trim()) return q.subject.trim();
  const n = q.question_number;
  if (n <= 25) return 'Mathematics';
  if (n <= 50) return 'Physics';
  return 'Chemistry';
}

function encodeImageUrlParens(text: string): string {
  return text.replace(
    /!\[([^\]]*)\]\((https?:\/\/[^\s)]*\([^)\s]*\)[^\s)]*)\)/g,
    (_m, alt: string, url: string) => `![${alt}](${url.replace(/\(/g, '%28').replace(/\)/g, '%29')})`,
  );
}

async function main() {
  loadEnvLocal();
  const dryRun = process.argv.includes('--dry-run');
  const onlyIdx = process.argv.indexOf('--only');
  const only = onlyIdx > -1 ? process.argv[onlyIdx + 1] : null;

  const repoRoot = path.resolve(process.cwd(), 'temp_jee_repo');
  const config = JSON.parse(fs.readFileSync(path.join(repoRoot, 'configs', 'jee.json'), 'utf8')) as TempEntry[];
  const entries = config.filter((e) => e.category === 'JEE Main' && (!only || e.id.startsWith(only)));
  if (!entries.length) throw new Error('No JEE Main entries found in temp_jee_repo/configs/jee.json');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const subjectIdBySlug = new Map<string, number>();
  const unitIdByKey = new Map<string, number>();
  const topicIdByKey = new Map<string, number>();

  async function ensureSubject(raw: string): Promise<number> {
    const meta = SUBJECT_META[raw.trim().toLowerCase()] ?? { slug: slugify(raw), name: raw.trim(), order: 99 };
    const cached = subjectIdBySlug.get(meta.slug);
    if (cached) return cached;
    const { data, error } = await supabase.from('subjects')
      .upsert({ slug: meta.slug, name: meta.name, description: '', display_order: meta.order }, { onConflict: 'slug' })
      .select('id, slug').single();
    if (error || !data) throw new Error(`Subject upsert failed (${raw}): ${error?.message}`);
    subjectIdBySlug.set(meta.slug, data.id);
    return data.id;
  }

  async function resolveUnitId(subjectId: number, chapterName: string): Promise<number> {
    const unitSlug = slugify(chapterName);
    const cacheKey = `${subjectId}:${unitSlug}`;
    const cached = unitIdByKey.get(cacheKey);
    if (cached) return cached;
    const { data: existing } = await supabase.from('units').select('id')
      .eq('subject_id', subjectId).eq('slug', unitSlug).maybeSingle();
    if (existing) { unitIdByKey.set(cacheKey, existing.id); return existing.id; }
    const { data: maxRow } = await supabase.from('units').select('unit_number')
      .eq('subject_id', subjectId).order('unit_number', { ascending: false }).limit(1).maybeSingle();
    const { data: created, error } = await supabase.from('units').insert({
      subject_id: subjectId, unit_number: (maxRow?.unit_number ?? 0) + 1,
      slug: unitSlug, name: chapterName.trim(), section: '', description: '',
    }).select('id').single();
    if (error || !created) throw new Error(`Unit insert failed (${chapterName}): ${error?.message}`);
    unitIdByKey.set(cacheKey, created.id);
    return created.id;
  }

  async function ensureTopicId(unitId: number, topicName: string): Promise<number> {
    const topicSlug = slugify(topicName);
    const cacheKey = `${unitId}:${topicSlug}`;
    const cached = topicIdByKey.get(cacheKey);
    if (cached) return cached;
    const { data: existing } = await supabase.from('topics').select('id')
      .eq('unit_id', unitId).eq('slug', topicSlug).maybeSingle();
    if (existing) { topicIdByKey.set(cacheKey, existing.id); return existing.id; }
    const { data: maxRow } = await supabase.from('topics').select('display_order')
      .eq('unit_id', unitId).order('display_order', { ascending: false }).limit(1).maybeSingle();
    const { data: created, error } = await supabase.from('topics').insert({
      unit_id: unitId, slug: topicSlug, name: topicName.trim(), display_order: (maxRow?.display_order ?? 0) + 1,
    }).select('id').single();
    if (error || !created) throw new Error(`Topic insert failed (${topicName}): ${error?.message}`);
    topicIdByKey.set(cacheKey, created.id);
    return created.id;
  }

  let grandChecked = 0;
  for (const entry of entries) {
    const raw = JSON.parse(fs.readFileSync(path.join(repoRoot, entry.path), 'utf8'));
    const questions: TempQuestion[] = Array.isArray(raw) ? raw : (raw.questions ?? raw.Questions ?? []);

    const [y, m, d] = (entry.date ?? '').split('-').map(Number);
    const monthName = MONTHS[(m ?? 1) - 1] ?? entry.session ?? '';
    const day = d ?? 1;
    const shiftWord = String(entry.shift) === '2' ? 'Evening' : 'Morning';
    const yearShift = `PYQ: Jee Main ${entry.year ?? y} ${monthName} ${day}${ordinalSuffix(day)} ${shiftWord} Shift`;

    // Copy local image assets -> public/question-images/<entry.id>/ and rewrite refs.
    const localRefs = new Set<string>();
    for (const q of questions) {
      for (const match of q.question_text.matchAll(/India\/undergraduate\/JEEMains\/assets\/([^\s)]+?\.png)/g)) localRefs.add(match[1]);
    }
    if (!dryRun && localRefs.size) {
      const destDir = path.resolve(process.cwd(), 'public', 'question-images', entry.id);
      fs.mkdirSync(destDir, { recursive: true });
      for (const file of localRefs) {
        const src = path.join(repoRoot, 'India', 'undergraduate', 'JEEMains', 'assets', file);
        if (!fs.existsSync(src)) throw new Error(`${entry.id}: referenced asset missing: ${file}`);
        fs.copyFileSync(src, path.join(destDir, file));
        console.log(`  asset copied: ${file} -> /question-images/${entry.id}/${file}`);
      }
    }

    let checkedCount = 0;
    const issues: string[] = [];
    for (const q of questions) {
      const externalId = `IMPORT-${entry.id}-${q.question_number}`;
      const subject = inferSubject(q);
      const chapter = q.topic?.trim() || 'General';
      let text = q.question_text ?? '';
      for (const file of localRefs) {
        text = text.split(`India/undergraduate/JEEMains/assets/${file}`).join(`/question-images/${entry.id}/${file}`);
      }
      text = encodeImageUrlParens(text);
      const opts = ['a', 'b', 'c', 'd'].map((k) => String(q.options?.[k] ?? '').trim());
      const hasOptions = opts.some((t) => t !== '');
      const qType = hasOptions ? 'mcq' : 'numerical';
      const answer = String(q.correct_answer ?? '').trim().toUpperCase();
      const scorable = qType === 'numerical'
        ? /^[0-9.\-]+$/.test(answer)
        : /^[A-D]$/.test(answer) && opts.every((t) => t !== '');
      if (!scorable) issues.push(`Q${q.question_number}: unscorable (ans=${answer || '∅'}, opts=${opts.filter(Boolean).length})`);
      if (scorable) checkedCount++;

      if (dryRun) continue;
      const subjectId = await ensureSubject(subject);
      const unitId = await resolveUnitId(subjectId, chapter);
      const topicId = await ensureTopicId(unitId, q.topic?.trim() || 'General');
      const { error } = await supabase.from('questions').upsert({
        external_id: externalId,
        topic_id: topicId,
        year_shift: yearShift,
        difficulty: q.difficulty?.trim() || 'Medium',
        q_type: qType,
        question_text: text,
        option_a: opts[0], option_b: opts[1], option_c: opts[2], option_d: opts[3],
        answer,
        solution: q.explanation?.trim() ?? '',
        diagram_url: '',
        checked: scorable,
      }, { onConflict: 'external_id' });
      if (error) throw new Error(`Question ${externalId}: ${error.message}`);
    }
    grandChecked += checkedCount;
    console.log(`${dryRun ? '[dry-run] ' : ''}${entry.id} "${yearShift}": ${questions.length} questions, ${checkedCount} checked${issues.length ? ' — issues: ' + issues.join('; ') : ''}`);
  }
  console.log(`${dryRun ? 'Dry run complete' : 'Seed complete'}: ${grandChecked} checked questions total.`);
}

main().catch((err) => { console.error('Seed failed:', err); process.exit(1); });
