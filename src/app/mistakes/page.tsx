'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import MistakeCard from './MistakeCard';
import { fetchMistakes } from './actions';
import dynamic from 'next/dynamic';

const Markdown = dynamic(() => import('@/components/Markdown'), {
  ssr: false,
  loading: () => null,
});

const SUBJECT_ORDER = ['Physics', 'Chemistry', 'Mathematics'];

type NotebookRow = {
  question_id: number;
  last_wrong_answer: string;
  retry_count: number;
  resolved: boolean;
  updated_at: string;
};

export default function MistakesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const [solved, setSolved] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<'All' | 'Physics' | 'Chemistry' | 'Mathematics'>('All');
  const [rows, setRows] = useState<NotebookRow[]>([]);
  const [qs, setQs] = useState<Map<number, any>>(new Map());
  const [topicById, setTopicById] = useState<Map<number, any>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const result = await fetchMistakes(solved);
        if (cancelled) return;
        if (!result.ok) { setError(result.message); setLoading(false); return; }

        const { rows: dbRows, qs: dbQs, topics: dbTopics } = result;

        const qMap = new Map<number, any>((dbQs ?? []).map((q: any) => [q.id, q]));
        const tMap = new Map<number, any>((dbTopics ?? []).map((t: any) => [t.id, t]));

        setRows(dbRows ?? []);
        setQs(qMap);
        setTopicById(tMap);
        setError('');
      } catch (e: any) {
        setError(e.message || 'Failed to load mistakes.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [solved]);

  const filterRows = rows.filter((r) => {
    const q = qs.get(r.question_id);
    if (!q) return false;
    const subject = topicById.get(q.topic_id)?.units?.subjects?.name ?? 'Other';
    if (subjectFilter === 'All') return true;
    return subject === subjectFilter;
  });

  const sections = new Map<string, NotebookRow[]>();
  for (const r of filterRows) {
    const q = qs.get(r.question_id);
    if (!q) continue;
    const subject = topicById.get(q.topic_id)?.units?.subjects?.name ?? 'Other';
    sections.set(subject, [...(sections.get(subject) ?? []), r]);
  }
  const orderedSections = [...sections.entries()].sort(([a], [b]) => {
    const ia = SUBJECT_ORDER.indexOf(a), ib = SUBJECT_ORDER.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b);
  });

  const tab = (active: boolean) =>
    `rounded px-3 py-1.5 text-sm ${active ? 'bg-sky-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`;

  const subjectBtn = (label: string, active: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-medium transition-all ${active
      ? 'bg-sky-600 text-white shadow-sm'
      : 'border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`;

  if (loading) {
    return (
      <div className="max-w-4xl space-y-6 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Mistake notebook</h1>
        <p className="text-slate-500">Loading your mistakes…</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="max-w-4xl space-y-6 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Mistake notebook</h1>
        <p role="alert" className="text-sm text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-semibold tracking-tight">Mistake notebook</h1>
        <div className="flex gap-2">
          <button
            onClick={() => setSolved(false)}
            className={tab(!solved)}
          >
            To fix
          </button>
          <button
            onClick={() => setSolved(true)}
            className={tab(solved)}
          >
            Solved
          </button>
        </div>
      </div>

      {/* Subject filter — instant client-side filtering */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        <button
          onClick={() => setSubjectFilter('All')}
          className={subjectBtn('All', subjectFilter === 'All')}
        >
          All
        </button>
        <button
          onClick={() => setSubjectFilter('Physics')}
          className={subjectBtn('Physics', subjectFilter === 'Physics')}
        >
          Physics
        </button>
        <button
          onClick={() => setSubjectFilter('Chemistry')}
          className={subjectBtn('Chemistry', subjectFilter === 'Chemistry')}
        >
          Chemistry
        </button>
        <button
          onClick={() => setSubjectFilter('Mathematics')}
          className={subjectBtn('Mathematics', subjectFilter === 'Mathematics')}
        >
          Mathematics
        </button>
      </div>

      {!rows.length && (
        <p className="text-slate-500">
          {solved ? 'Nothing solved yet.' : 'No mistakes yet. Wrong answers from your tests appear here.'}
        </p>
      )}
      {orderedSections.map(([subject, items]) => (
        <section key={subject} className="space-y-4">
          <h2 className="flex items-baseline gap-2 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">
            {subject}
            <span className="text-sm font-normal text-slate-500">{items.length} {solved ? 'solved' : 'to fix'}</span>
          </h2>
          {items.map((r) => {
            const q = qs.get(r.question_id);
            if (!q) return null;
            const t = topicById.get(q.topic_id);
            return (
              <MistakeCard key={`${q.id}-${r.retry_count}-${r.resolved}`} id={q.id} type={q.q_type}
                text={q.question_text} options={[q.option_a, q.option_b, q.option_c, q.option_d]}
                cardImage={q.card_image_url
                  ? (q.card_image_url.startsWith('/') ? q.card_image_url : `/${q.card_image_url}`)
                  : (q.question_text === '' && q.diagram_url.includes('/question-cards/')
                    ? (q.diagram_url.startsWith('/') ? q.diagram_url : `/${q.diagram_url}`) : '')}
                diagram={q.diagram_url && !q.diagram_url.includes('/question-cards/')
                  ? (q.diagram_url.startsWith('/') ? q.diagram_url : `/${q.diagram_url}`) : ''}
                topic={`${t?.units?.name ?? ''}: ${t?.name ?? ''}`} lastWrong={r.last_wrong_answer}
                retries={r.retry_count} resolved={r.resolved} />
            );
          })}
        </section>
      ))}
      {orderedSections.length === 0 && (
        <p className="text-slate-500">
          No {subjectFilter === 'All' ? '' : subjectFilter + ' '}mistakes to show.
        </p>
      )}
    </div>
  );
}
