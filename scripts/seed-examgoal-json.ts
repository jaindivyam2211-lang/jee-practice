/**
 * Seed ExamGOAL-Ollama vision JSON (scripts/extract_examgoal_ollama.py output)
 * into the existing Supabase schema — same `questions` table/routes as the
 * legacy CSV pipeline, so /tests, attempt, results and scoring work unchanged.
 *
 * Mapping:
 *   paper_slug + q_num        -> questions.external_id  (PYQ-<slug>-<n>)
 *   year_shift (from JSON)    -> questions.year_shift   ("PYQ: Jee Main ...")
 *   question_latex            -> questions.question_text ($...$ KaTeX inline)
 *   diagram_file              -> questions.diagram_url  (/question-images/<slug>/<file>)
 *   options[].text_latex      -> option_a..d (image_file appended as bare path,
 *                                which Markdown.tsx renders as an <img>)
 *   q_type                    -> mcq | numerical
 *   correct_answer            -> questions.answer
 *   out_of_syllabus           -> questions.is_out_of_syllabus (best-effort;
 *                                column arrives via supabase/qa_oos.sql)
 *   topic_id                  -> preserved from an existing row with the same
 *                                external_id; otherwise a per-subject
 *                                "General" unit/topic (keeps subject tabs working).
 *   checked                   -> true only when scorable (answer present, and
 *                                MCQ has 4 options each with text or image).
 *
 * Usage:  npm run seed:ollama -- data/examgoal-ollama/<slug>.json [...]
 *         (add --dry-run to validate without writing)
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
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

interface OllamaOption { label: string; text_latex?: string; has_image?: boolean; image_file?: string }
interface OllamaQuestion {
  q_num: number; subject: string; q_type?: string; out_of_syllabus?: boolean;
  question_latex: string; has_diagram?: boolean; diagram_file?: string;
  options?: OllamaOption[]; correct_answer?: string;
}
interface OllamaPaper { paper_slug: string; source_pdf?: string; year_shift: string; questions: OllamaQuestion[]; answer_key_source?: string }

const SUBJECT_META: Record<string, { slug: string; name: string; order: number }> = {
  physics: { slug: 'physics', name: 'Physics', order: 1 },
  chemistry: { slug: 'chemistry', name: 'Chemistry', order: 2 },
  mathematics: { slug: 'mathematics', name: 'Mathematics', order: 3 },
  maths: { slug: 'mathematics', name: 'Mathematics', order: 3 },
};

async function main() {
  loadEnvLocal();
  const dryRun = process.argv.includes('--dry-run');
  const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (!files.length) {
    console.error('Usage: npm run seed:ollama -- <json> [...] [--dry-run]');
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
    process.exit(1);
  }
  const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  const subjectIdBySlug = new Map<string, number>();
  const generalTopicBySubject = new Map<number, number>();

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

  async function generalTopicId(subjectId: number): Promise<number> {
    const cached = generalTopicBySubject.get(subjectId);
    if (cached) return cached;
    const { data: unit } = await supabase.from('units').select('id')
      .eq('subject_id', subjectId).eq('slug', 'general').maybeSingle();
    let unitId = unit?.id;
    if (!unitId) {
      const { data: maxRow } = await supabase.from('units').select('unit_number')
        .eq('subject_id', subjectId).order('unit_number', { ascending: false }).limit(1).maybeSingle();
      const { data: created, error } = await supabase.from('units').insert({
        subject_id: subjectId, unit_number: (maxRow?.unit_number ?? 0) + 1,
        slug: 'general', name: 'General', section: '', description: '',
      }).select('id').single();
      if (error || !created) throw new Error(`General unit insert failed: ${error?.message}`);
      unitId = created.id;
    }
    const { data: topic } = await supabase.from('topics').select('id')
      .eq('unit_id', unitId).eq('slug', 'general').maybeSingle();
    let topicId = topic?.id;
    if (!topicId) {
      const { data: created, error } = await supabase.from('topics').insert({
        unit_id: unitId, slug: 'general', name: 'General', display_order: 1,
      }).select('id').single();
      if (error || !created) throw new Error(`General topic insert failed: ${error?.message}`);
      topicId = created.id;
    }
    generalTopicBySubject.set(subjectId, topicId);
    return topicId;
  }

  let grandChecked = 0;
  for (const file of files) {
    const paper = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), file), 'utf8')) as OllamaPaper;
    const slug = paper.paper_slug;
    const imgBase = `/question-images/${slug}`;
    const externalIds = paper.questions.map((q) => `PYQ-${slug}-${q.q_num}`);

    // Preserve existing topic assignment (chapter mapping from the old pipeline).
    const existingTopic = new Map<string, number>();
    if (!dryRun) {
      for (let i = 0; i < externalIds.length; i += 200) {
        const { data } = await supabase.from('questions').select('external_id, topic_id')
          .in('external_id', externalIds.slice(i, i + 200));
        for (const r of data ?? []) existingTopic.set(r.external_id as string, r.topic_id as number);
      }
    }

    let checkedCount = 0;
    const issues: string[] = [];
    for (const q of paper.questions) {
      const externalId = `PYQ-${slug}-${q.q_num}`;
      const qType = String(q.q_type ?? 'MCQ').toUpperCase().startsWith('NUM') ? 'numerical' : 'mcq';
      const opts: string[] = ['', '', '', ''];
      for (const [i, o] of (q.options ?? []).entries()) {
        if (i > 3) break;
        const parts: string[] = [];
        if (o.text_latex?.trim()) parts.push(o.text_latex.trim());
        if (o.image_file) parts.push(`${imgBase}/${o.image_file}`);
        opts[i] = parts.join('\n');
      }
      const answer = String(q.correct_answer ?? '').trim();
      const scorable = !!answer && (qType === 'numerical' || opts.every((t) => t.trim() !== ''));
      if (!answer) issues.push(`Q${q.q_num}: missing answer`);
      if (qType === 'mcq' && !scorable && answer) issues.push(`Q${q.q_num}: incomplete options`);
      if (!q.question_latex?.trim()) issues.push(`Q${q.q_num}: empty stem`);
      if (scorable) checkedCount++;

      if (dryRun) continue;
      const topicId = existingTopic.get(externalId) ?? (await generalTopicId(await ensureSubject(q.subject)));
      const { error } = await supabase.from('questions').upsert({
        external_id: externalId,
        topic_id: topicId,
        year_shift: paper.year_shift,
        difficulty: 'Medium',
        q_type: qType,
        question_text: q.question_latex,
        option_a: opts[0], option_b: opts[1], option_c: opts[2], option_d: opts[3],
        answer: qType === 'mcq' ? answer.toUpperCase() : answer,
        solution: '',
        diagram_url: q.diagram_file ? `${imgBase}/${q.diagram_file}` : '',
        checked: scorable,
      }, { onConflict: 'external_id' });
      if (error) throw new Error(`Question ${externalId}: ${error.message}`);

      if (q.out_of_syllabus) {
        // Best-effort: column exists only after supabase/qa_oos.sql has been run.
        await supabase.from('questions').update({ is_out_of_syllabus: true }).eq('external_id', externalId);
      }
    }
    grandChecked += checkedCount;
    console.log(`${dryRun ? '[dry-run] ' : ''}${slug}: ${paper.questions.length} questions, ${checkedCount} checked/scorable${issues.length ? ' — issues: ' + issues.join('; ') : ''}`);
  }
  console.log(`${dryRun ? 'Dry run complete' : 'Seed complete'}: ${grandChecked} checked questions total.`);
}

main().catch((err) => { console.error('Seed failed:', err); process.exit(1); });
