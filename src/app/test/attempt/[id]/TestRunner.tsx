'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Markdown from '@/components/Markdown';
import { saveAnswer, submitTest } from '../../actions';
import { MARKS_CORRECT, MARKS_WRONG_MCQ, MARKS_WRONG_NUMERICAL } from '@/lib/scoring';

type Q = { id: number; type: string; text: string; options: string[]; diagram: string; cardImage?: string; subject: string; oos?: boolean; formula?: boolean };
type A = { selected: string; marked: boolean; time: number };

const SUBJECT_CHIP: Record<string, string> = {
  Physics: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
  Chemistry: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  Mathematics: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300',
};

export default function TestRunner({ attemptId, title, expiresAt, serverNow, questions, initial }: {
  attemptId: string; title?: string; expiresAt: string; serverNow: number; questions: Q[]; initial: Record<number, A>;
}) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<number, A>>(initial);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const offset = useRef(serverNow - Date.now());
  const [left, setLeft] = useState(() => Math.max(0, new Date(expiresAt).getTime() - serverNow));
  const shownAt = useRef(Date.now());
  const done = useRef(false);
  const [visited, setVisited] = useState<Set<number>>(() => {
    const s = new Set<number>([0]);
    questions.forEach((q, idx) => {
      const a = initial[q.id];
      if (a && (a.selected || a.marked)) s.add(idx);
    });
    return s;
  });
  const [tab, setTab] = useState<string>(questions[0]?.subject ?? '');

  useEffect(() => {
    setVisited((prev) => {
      if (prev.has(i)) return prev;
      const next = new Set(prev);
      next.add(i);
      return next;
    });
    setTab(questions[i]?.subject ?? '');
  }, [i, questions]);

  const q = questions[i];
  const a = answers[q.id] ?? { selected: '', marked: false, time: 0 };

  const subjects = useMemo(() => [...new Set(questions.map((x) => x.subject))], [questions]);
  const tabQuestions = useMemo(
    () => questions.map((x, idx) => ({ x, idx })).filter(({ x }) => x.subject === tab),
    [questions, tab],
  );

  const statusOf = (idx: number) => {
    const s = answers[questions[idx].id];
    const answered = !!s?.selected;
    const marked = !!s?.marked;
    if (answered && marked) return 'ansMarked';
    if (answered) return 'answered';
    if (marked) return 'marked';
    if (visited.has(idx)) return 'notAnswered';
    return 'notVisited';
  };

  const counts = useMemo(() => {
    const c = { answered: 0, marked: 0, ansMarked: 0, notAnswered: 0, notVisited: 0 };
    questions.forEach((_, idx) => {
      const st = statusOf(idx);
      if (st === 'answered') c.answered++;
      else if (st === 'marked') c.marked++;
      else if (st === 'ansMarked') { c.answered++; c.ansMarked++; }
      else if (st === 'notAnswered') c.notAnswered++;
      else c.notVisited++;
    });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, visited, questions]);

  const subjectSummary = useMemo(() => subjects.map((subj) => {
    const idxs = questions.map((x, idx) => ({ x, idx })).filter(({ x }) => x.subject === subj).map(({ idx }) => idx);
    const sum = { subj, total: idxs.length, answered: 0, marked: 0, unanswered: 0, notVisited: 0 };
    for (const idx of idxs) {
      const st = statusOf(idx);
      if (st === 'answered' || st === 'ansMarked') sum.answered++;
      if (st === 'marked' || st === 'ansMarked') sum.marked++;
      if (st === 'notAnswered') sum.unanswered++;
      if (st === 'notVisited') sum.notVisited++;
    }
    return sum;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [answers, visited, questions, subjects]);

  const timeNow = (id: number) =>
    (answers[id]?.time ?? 0) + Math.round((Date.now() - shownAt.current) / 1000);

  async function persist(id: number, next: A) {
    const res = await saveAnswer({ attemptId, questionId: id, selected: next.selected, marked: next.marked, timeSpentSec: next.time });
    if (!res.ok && !done.current) setError('Could not save your last answer. Check your connection.');
    else setError('');
  }

  function update(patch: Partial<A>) {
    const next = { ...a, ...patch, time: timeNow(q.id) };
    shownAt.current = Date.now();
    setAnswers({ ...answers, [q.id]: next });
    void persist(q.id, next);
  }

  function goTo(n: number) {
    const next = { ...a, time: timeNow(q.id) };
    setAnswers({ ...answers, [q.id]: next });
    if (next.time !== a.time) void persist(q.id, next);
    shownAt.current = Date.now();
    setI(n);
    setConfirming(false);
  }

  function saveAndNext() {
    if (i < questions.length - 1) goTo(i + 1);
    else setConfirming(true);
  }

  function markAndNext() {
    const next = { ...a, marked: !a.marked, time: timeNow(q.id) };
    shownAt.current = Date.now();
    setAnswers({ ...answers, [q.id]: next });
    void persist(q.id, next);
    if (i < questions.length - 1) {
      setI(i + 1);
      setConfirming(false);
    } else setConfirming(true);
  }

  async function finish() {
    if (done.current) return;
    done.current = true;
    setSubmitting(true);
    await persist(q.id, { ...a, time: timeNow(q.id) });
    await submitTest(attemptId);
    router.replace(`/results/${attemptId}`);
  }

  useEffect(() => {
    const t = setInterval(() => {
      const remaining = new Date(expiresAt).getTime() - (Date.now() + offset.current);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) void finish();
    }, 1000);
    return () => clearInterval(t);
  });

  const mm = String(Math.floor(left / 60000)).padStart(2, '0');
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
  const hh = Math.floor(left / 3600000);
  const answeredCount = counts.answered;
  const letters = ['A', 'B', 'C', 'D'];
  const timerCls = left < 300000 ? 'text-rose-600 dark:text-rose-400' : left < 1800000 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300';

  const paletteCls = (idx: number) => {
    const st = statusOf(idx);
    const base = 'relative h-9 rounded-md border text-sm font-medium transition-colors ';
    if (st === 'answered') return base + 'border-emerald-600 bg-emerald-600 text-white';
    if (st === 'ansMarked') return base + 'border-violet-600 bg-violet-600 text-white';
    if (st === 'marked') return base + 'border-violet-500 bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300';
    if (st === 'notAnswered') return base + 'border-rose-600 bg-rose-600 text-white';
    return base + 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700';
  };

  return (
    <div className="space-y-4">
      {/* Header: title, progress, timer */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          {title && <p className="truncate text-sm font-medium text-slate-500">{title}</p>}
          <p className="text-sm text-slate-500">
            Question {i + 1} of {questions.length} · Answered {answeredCount}/{questions.length}
          </p>
        </div>
        <span className={`font-mono-nums rounded-full border border-slate-300 px-4 py-1.5 text-lg font-semibold dark:border-slate-700 ${timerCls}`} role="timer" aria-label={`${hh} hours ${mm} minutes ${ss} seconds left`}>
          {hh > 0 ? `${hh}:` : ''}{mm}:{ss}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden="true">
        <div className="h-full rounded-full bg-emerald-600 transition-all duration-500" style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }} />
      </div>

      {/* Subject tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Subjects">
        {subjects.map((subj) => (
          <button key={subj} type="button" role="tab" aria-selected={tab === subj}
            onClick={() => { const first = questions.findIndex((x) => x.subject === subj); if (first >= 0) goTo(first); }}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${tab === subj ? 'bg-sky-600 text-white' : 'border border-slate-300 text-slate-600 hover:border-sky-600 hover:text-sky-600 dark:border-slate-700 dark:text-slate-300'}`}>
            {subj}
          </button>
        ))}
      </div>

      <div className="grid gap-8 md:grid-cols-[1fr_16rem]">
        <div className="max-w-2xl space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`rounded-full px-3 py-1 font-medium ${SUBJECT_CHIP[q.subject] ?? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'}`}>{q.subject}</span>
            <span className="rounded-full border border-slate-300 px-3 py-1 text-slate-600 dark:border-slate-700 dark:text-slate-300">
              {q.type === 'numerical' ? `Numerical · +${MARKS_CORRECT} / ${MARKS_WRONG_NUMERICAL}` : `MCQ · +${MARKS_CORRECT} / ${MARKS_WRONG_MCQ}`}
            </span>
            {q.oos && <span className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-800 ring-1 ring-amber-400 dark:bg-amber-950/60 dark:text-amber-300">Out of syllabus · JEE 2027</span>}
            {a.marked && <span className="rounded-full bg-violet-100 px-3 py-1 font-medium text-violet-800 dark:bg-violet-950/60 dark:text-violet-300">Marked for review</span>}
          </div>

          {q.cardImage ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={q.cardImage} alt={`Question ${i + 1}`} loading="lazy" decoding="async" className="w-full" />
            </div>
          ) : (
            <>
              {q.text && <Markdown>{q.text}</Markdown>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {q.diagram && <img src={q.diagram} alt="Question diagram" loading="lazy" decoding="async" className="max-w-full rounded bg-white p-2" />}
            </>
          )}
          {q.type === 'mcq' ? (
            q.cardImage && q.options.every((o) => !o.trim()) ? (
              <div role="radiogroup" aria-label="Options" className="flex flex-wrap gap-2">
                {q.options.map((_, k) => (
                  <button key={k} type="button" role="radio" aria-checked={a.selected === letters[k]}
                    onClick={() => update({ selected: letters[k] })}
                    aria-label={`Option ${letters[k]}`}
                    className={`h-12 w-12 rounded-xl border text-base font-semibold transition-all ${a.selected === letters[k]
                      ? 'border-sky-600 bg-sky-50 text-sky-800 shadow-sm dark:bg-sky-950 dark:text-sky-200' : 'border-slate-300 text-slate-700 hover:border-sky-400 dark:border-slate-700 dark:text-slate-200'}`}>
                    {letters[k]}
                  </button>
                ))}
              </div>
            ) : (
              <div role="radiogroup" aria-label="Options" className="space-y-2">
                {q.options.map((o, k) => (
                  <button key={k} type="button" role="radio" aria-checked={a.selected === letters[k]}
                    onClick={() => update({ selected: letters[k] })}
                    className={`flex w-full items-baseline gap-3 rounded-xl border px-4 py-3 text-left transition-all ${a.selected === letters[k]
                      ? 'border-sky-600 bg-sky-50 shadow-sm dark:bg-sky-950' : 'border-slate-300 hover:border-sky-400 dark:border-slate-700'}`}>
                    <span className="text-sm text-slate-500">{letters[k]}</span>
                    <span className="flex-1"><Markdown>{o}</Markdown></span>
                  </button>
                ))}
              </div>
            )
          ) : (
            <label className="block space-y-1">
              <span className="text-sm text-slate-500">Your answer (number)</span>
              <input inputMode="decimal" value={a.selected}
                onChange={(e) => update({ selected: e.target.value })}
                className="w-40 rounded border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700" />
            </label>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={saveAndNext}
              className="rounded-full bg-sky-600 px-5 py-2 font-medium text-white transition-transform hover:-translate-y-0.5 hover:shadow">
              Save &amp; Next</button>
            <button type="button" onClick={markAndNext} aria-pressed={a.marked}
              className={`rounded-full border px-4 py-2 ${a.marked ? 'border-violet-500 text-violet-700 dark:text-violet-300' : 'border-slate-300 dark:border-slate-700'}`}>
              {a.marked ? 'Unmark &amp; Next' : 'Mark for Review & Next'}</button>
            <button type="button" onClick={() => update({ selected: '' })}
              className="rounded-full border border-slate-300 px-4 py-2 dark:border-slate-700">Clear Response</button>
            <button type="button" onClick={() => goTo(Math.max(0, i - 1))} disabled={i === 0}
              className="rounded-full border border-slate-300 px-4 py-2 disabled:opacity-40 dark:border-slate-700">Back</button>
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>

        <aside className="space-y-4">
          <div className="paper p-4">
            <p className="mb-3 text-sm font-semibold">{tab} palette</p>
            <div className="grid grid-cols-5 gap-2">
              {tabQuestions.map(({ idx }) => (
                <button key={questions[idx].id} type="button" onClick={() => goTo(idx)} aria-label={`Question ${idx + 1}${questions[idx].oos ? ' (out of syllabus)' : ''}`}
                  aria-current={idx === i}
                  className={`${paletteCls(idx)} ${idx === i ? 'ring-2 ring-sky-600 ring-offset-1 dark:ring-offset-slate-950' : ''}`}>
                  {idx + 1}
                  {statusOf(idx) === 'ansMarked' && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-emerald-300" aria-hidden="true" />}
                  {questions[idx].oos && <span className="absolute bottom-0.5 left-0.5 h-2 w-2 rounded-full bg-amber-300 ring-1 ring-amber-600" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>

          <div className="paper space-y-2 p-4 text-sm" aria-label="Palette legend">
            <p className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-emerald-600" /> Answered <span className="ml-auto font-mono-nums">{counts.answered}</span></p>
            <p className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-rose-600" /> Not Answered <span className="ml-auto font-mono-nums">{counts.notAnswered}</span></p>
            <p className="flex items-center gap-2"><span className="relative h-4 w-4 rounded bg-violet-600"><span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-emerald-300" /></span> Answered &amp; Marked <span className="ml-auto font-mono-nums">{counts.ansMarked}</span></p>
            <p className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-violet-100 ring-1 ring-violet-500 dark:bg-violet-950" /> Marked <span className="ml-auto font-mono-nums">{counts.marked}</span></p>
            <p className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-slate-200 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700" /> Not Visited <span className="ml-auto font-mono-nums">{counts.notVisited}</span></p>
            {questions.some((x) => x.oos) && (
              <p className="flex items-center gap-2"><span className="h-4 w-4 rounded-full bg-amber-300 ring-1 ring-amber-600" /> Out of syllabus <span className="ml-auto font-mono-nums">{questions.filter((x) => x.oos).length}</span></p>
            )}
          </div>

          <button type="button" onClick={() => setConfirming(true)}
            className="w-full rounded-full bg-emerald-700 px-4 py-2.5 font-semibold text-white transition-transform hover:-translate-y-0.5 hover:shadow">
            Submit Test</button>
        </aside>
      </div>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h2 id="submit-title" className="text-xl font-semibold">Submit test?</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-2 font-medium">Section</th>
                  <th className="px-2 py-2 text-right font-medium">Answered</th>
                  <th className="px-2 py-2 text-right font-medium">Marked</th>
                  <th className="px-2 py-2 text-right font-medium">Unanswered</th>
                  <th className="py-2 pl-2 text-right font-medium">Not visited</th>
                </tr>
              </thead>
              <tbody>
                {subjectSummary.map((s) => (
                  <tr key={s.subj} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-2 pr-2">{s.subj}</td>
                    <td className="px-2 py-2 text-right font-mono-nums">{s.answered}/{s.total}</td>
                    <td className="px-2 py-2 text-right font-mono-nums">{s.marked}</td>
                    <td className="px-2 py-2 text-right font-mono-nums">{s.unanswered}</td>
                    <td className="py-2 pl-2 text-right font-mono-nums">{s.notVisited}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-sm text-slate-500">
              {counts.notVisited} not visited · {counts.notAnswered} unanswered. Once submitted, answers cannot be changed.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={finish} disabled={submitting}
                className="flex-1 rounded-full bg-emerald-700 px-4 py-2.5 font-semibold text-white disabled:opacity-60">
                {submitting ? 'Submitting…' : 'Yes, submit'}</button>
              <button type="button" onClick={() => setConfirming(false)} disabled={submitting}
                className="flex-1 rounded-full border border-slate-300 px-4 py-2.5 dark:border-slate-700">Keep going</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
