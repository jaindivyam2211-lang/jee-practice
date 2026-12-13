// Apply conservative chapter tags to card-backed PYQ questions.
//
// Safety rules:
// - Dry-run unless --apply is passed.
// - Default confidence filter is "high" (data/chapter-tags.json may also
//   contain medium-confidence candidates from classify_chapters.py).
// - Only rows currently under a legacy blank-section unit are moved. Rows
//   already under a canonical unit are never overwritten unless --overwrite is
//   passed; disagreements are otherwise reported as conflicts and skipped.
// - A JSON backup of every affected question's old topic_id is written before
//   any update when --apply is used.
//
// Usage:
//   npx tsx scripts/apply_chapter_tags.ts [--confidence high|medium|all] [--limit N]
//   npx tsx scripts/apply_chapter_tags.ts --apply [--confidence high]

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

type Tag = {
  unit_number: number;
  subject: string;
  chapter: string;
  confidence: string;
  paper: string;
  q_num: number;
};

type Operation = {
  questionId: number;
  externalId: string;
  oldTopicId: number;
  newTopicId: number;
  subject: string;
  chapter: string;
  unitNumber: number;
  checked: boolean;
};

const TOPIC_SLUG = 'pyq-questions';
const TOPIC_NAME = 'PYQ Questions';

async function fetchAll<T>(supabase: any, table: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(columns).order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(`${table} query failed: ${error.message}`);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

async function main() {
  loadEnvLocal();
  const apply = process.argv.includes('--apply');
  const overwrite = process.argv.includes('--overwrite');
  const confArg = process.argv.find((a) => a.startsWith('--confidence='));
  const confIdx = process.argv.indexOf('--confidence');
  const confidence = confArg?.split('=')[1] ?? (confIdx >= 0 ? process.argv[confIdx + 1] : undefined) ?? 'high';
  if (!['high', 'medium', 'ml', 'ml2', 'ml3', 'vision', 'all'].includes(confidence)) {
    throw new Error('--confidence must be high, medium, ml, ml2, ml3, vision, or all');
  }
  const tagsArg = process.argv.find((a) => a.startsWith('--tags='));
  const tagsFile = tagsArg?.split('=')[1] ?? 'data/chapter-tags.json';
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = Number(limitArg?.split('=')[1] ?? process.argv[process.argv.indexOf('--limit') + 1] ?? 0) || 0;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');

  const tagsPath = path.resolve(process.cwd(), tagsFile);
  const rawTags = JSON.parse(fs.readFileSync(tagsPath, 'utf8')) as Record<string, Tag>;
  let entries = Object.entries(rawTags).sort(([a], [b]) => a.localeCompare(b));
  if (confidence !== 'all') entries = entries.filter(([, t]) => t.confidence === confidence);
  if (limit) entries = entries.slice(0, limit);

  const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const subjects = await fetchAll<{ id: number; slug: string; name: string }>(supabase, 'subjects', 'id, slug, name');
  const units = await fetchAll<{ id: number; subject_id: number; unit_number: number; slug: string; name: string; section: string }>(
    supabase,
    'units',
    'id, subject_id, unit_number, slug, name, section',
  );
  const topics = await fetchAll<{ id: number; unit_id: number; slug: string; name: string; display_order: number }>(
    supabase,
    'topics',
    'id, unit_id, slug, name, display_order',
  );
  const questions = await fetchAll<{ id: number; external_id: string; topic_id: number; checked: boolean }>(
    supabase,
    'questions',
    'id, external_id, topic_id, checked',
  );

  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const unitById = new Map(units.map((u) => [u.id, u]));
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const canonicalBySubjectUnit = new Map<string, (typeof units)[number]>();
  for (const unit of units) {
    if (!(unit.section ?? '').trim()) continue;
    const subjectName = subjectById.get(unit.subject_id)?.name;
    if (subjectName) canonicalBySubjectUnit.set(`${subjectName}|${unit.unit_number}`, unit);
  }
  const questionByExternal = new Map(questions.map((q) => [q.external_id, q]));

  const targetUnitByKey = new Map<string, (typeof units)[number]>();
  const invalid: string[] = [];
  const missing: string[] = [];
  const conflicts: string[] = [];
  const mismatchedSubject: string[] = [];
  const eligibleTags: { tag: Tag; externalId: string; questionId: number; oldTopicId: number; targetUnitId: number; checked: boolean }[] = [];
  let alreadyPlaced = 0;

  for (const [key, tag] of entries) {
    const externalId = `PYQ-${tag.paper}-${tag.q_num}`;
    const targetUnit = canonicalBySubjectUnit.get(`${tag.subject}|${tag.unit_number}`);
    if (!targetUnit) {
      invalid.push(`${externalId}: no canonical unit for ${tag.subject} #${tag.unit_number}`);
      continue;
    }
    if (targetUnit.name !== tag.chapter) {
      invalid.push(`${externalId}: chapter mismatch (tag="${tag.chapter}", db="${targetUnit.name}")`);
      continue;
    }
    targetUnitByKey.set(`${tag.subject}|${tag.unit_number}`, targetUnit);

    const question = questionByExternal.get(externalId);
    if (!question) {
      missing.push(`${externalId} (${key})`);
      continue;
    }
    const currentTopic = topicById.get(question.topic_id);
    const currentUnit = currentTopic ? unitById.get(currentTopic.unit_id) : undefined;
    if (!currentTopic || !currentUnit) {
      mismatchedSubject.push(`${externalId}: current topic/unit not found`);
      continue;
    }
    const currentSubjectName = subjectById.get(currentUnit.subject_id)?.name;
    if (currentSubjectName !== tag.subject) {
      mismatchedSubject.push(`${externalId}: subject mismatch (tag=${tag.subject}, db=${currentSubjectName})`);
      continue;
    }
    if ((currentUnit.section ?? '').trim()) {
      if (currentUnit.id === targetUnit.id) {
        alreadyPlaced++;
        continue;
      }
      if (!overwrite) {
        conflicts.push(`${externalId}: already canonical "${currentUnit.name}", tag says "${tag.chapter}"`);
        continue;
      }
      // --overwrite: fall through and move the row (backup covers rollback).
    }
    eligibleTags.push({
      tag,
      externalId,
      questionId: question.id,
      oldTopicId: question.topic_id,
      targetUnitId: targetUnit.id,
      checked: !!question.checked,
    });
  }

  const topicByUnitSlug = new Map(topics.map((t) => [`${t.unit_id}|${t.slug}`, t]));
  const unitsNeedingTopic = [...new Set(eligibleTags.map((e) => e.targetUnitId))]
    .filter((unitId) => !topicByUnitSlug.has(`${unitId}|${TOPIC_SLUG}`));

  console.log(`${apply ? 'APPLY' : 'DRY RUN'} confidence=${confidence} overwrite=${overwrite} tags=${entries.length}`);
  console.log(`eligible=${eligibleTags.length} checked=${eligibleTags.filter((e) => e.checked).length} alreadyPlaced=${alreadyPlaced}`);
  console.log(`invalid=${invalid.length} missingRows=${missing.length} conflicts=${conflicts.length} subjectMismatches=${mismatchedSubject.length}`);
  console.log(`topicsToCreate=${unitsNeedingTopic.length}`);
  for (const label of ['invalid', 'missing', 'conflict', 'subject mismatch']) {
    const list = label === 'invalid' ? invalid : label === 'missing' ? missing : label === 'conflict' ? conflicts : mismatchedSubject;
    if (list.length) console.log(`  ${label} sample: ${list.slice(0, 5).join(' | ')}`);
  }
  const byChapter = new Map<string, number>();
  for (const e of eligibleTags) byChapter.set(`${e.tag.subject} — ${e.tag.chapter}`, (byChapter.get(`${e.tag.subject} — ${e.tag.chapter}`) ?? 0) + 1);
  console.log('top chapters:', [...byChapter].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k}: ${v}`).join('; '));

  if (invalid.length || missing.length) {
    throw new Error('Preflight found invalid/missing tags; refusing to change the DB. Fix data/chapter-tags.json first.');
  }
  if (!apply) {
    console.log('Dry run only. Re-run with --apply to write backup + updates.');
    return;
  }

  // Ensure one PYQ topic under each needed canonical unit.
  const targetTopicByUnit = new Map<number, number>();
  for (const unitId of new Set(eligibleTags.map((e) => e.targetUnitId))) {
    const existing = topicByUnitSlug.get(`${unitId}|${TOPIC_SLUG}`);
    if (existing) {
      targetTopicByUnit.set(unitId, existing.id);
      continue;
    }
    const maxOrder = Math.max(0, ...topics.filter((t) => t.unit_id === unitId).map((t) => t.display_order ?? 0));
    const { data, error } = await supabase
      .from('topics')
      .insert({ unit_id: unitId, slug: TOPIC_SLUG, name: TOPIC_NAME, display_order: maxOrder + 1 })
      .select('id')
      .single();
    if (error || !data) {
      // Unique race: another process may have created it.
      const { data: again } = await supabase.from('topics').select('id').eq('unit_id', unitId).eq('slug', TOPIC_SLUG).maybeSingle();
      if (!again) throw new Error(`Topic insert failed for unit ${unitId}: ${error?.message}`);
      targetTopicByUnit.set(unitId, again.id);
    } else {
      targetTopicByUnit.set(unitId, data.id);
    }
  }

  const operations: Operation[] = eligibleTags.map((e) => ({
    questionId: e.questionId,
    externalId: e.externalId,
    oldTopicId: e.oldTopicId,
    newTopicId: targetTopicByUnit.get(e.targetUnitId)!,
    subject: e.tag.subject,
    chapter: e.tag.chapter,
    unitNumber: e.tag.unit_number,
    checked: e.checked,
  }));

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.resolve(process.cwd(), 'data', `chapter-tag-backup-${stamp}.json`);
  fs.writeFileSync(
    backupPath,
    JSON.stringify({ generatedAt: new Date().toISOString(), confidence, operations }, null, 2),
    'utf8',
  );
  console.log(`backup=${backupPath} operations=${operations.length}`);

  // Group by old->new topic so each UPDATE is narrow and auditable.
  const groups = new Map<string, Operation[]>();
  for (const op of operations) {
    const key = `${op.oldTopicId}->${op.newTopicId}`;
    groups.set(key, [...(groups.get(key) ?? []), op]);
  }

  let updated = 0;
  for (const ops of groups.values()) {
    for (let i = 0; i < ops.length; i += 100) {
      const chunk = ops.slice(i, i + 100);
      const { data, error } = await supabase
        .from('questions')
        .update({ topic_id: chunk[0].newTopicId })
        .in('id', chunk.map((c) => c.questionId))
        .select('id');
      if (error) throw new Error(`Update failed for topic ${chunk[0].newTopicId}: ${error.message}`);
      updated += data?.length ?? 0;
      if ((data?.length ?? 0) !== chunk.length) {
        throw new Error(`Update count mismatch for topic ${chunk[0].newTopicId}: expected ${chunk.length}, got ${data?.length ?? 0}`);
      }
    }
  }
  console.log(`updated=${updated}`);

  // Verify the written rows now point at the intended topics.
  const verifyIds = operations.map((o) => o.questionId);
  const verified = new Map<number, number>();
  for (let i = 0; i < verifyIds.length; i += 1000) {
    const { data, error } = await supabase.from('questions').select('id, topic_id').in('id', verifyIds.slice(i, i + 1000));
    if (error) throw new Error(`Verify query failed: ${error.message}`);
    for (const row of data ?? []) verified.set(row.id, row.topic_id);
  }
  const mismatches = operations.filter((o) => verified.get(o.questionId) !== o.newTopicId);
  console.log(`verified=${operations.length - mismatches.length}/${operations.length}`);
  if (mismatches.length) {
    throw new Error(`Verification mismatches: ${mismatches.slice(0, 5).map((o) => o.externalId).join(', ')} (backup=${backupPath})`);
  }
}

main().catch((err) => {
  console.error('Apply chapter tags failed:', err);
  process.exit(1);
});
