'use client';

import { useState } from 'react';
import Markdown from '@/components/Markdown';
import { retryMistake } from './actions';

type Props = {
  id: number; type: string; text: string; options: string[]; diagram: string; cardImage?: string;
  topic: string; lastWrong: string; retries: number; resolved: boolean;
};
type Result = { correct: boolean; answer: string; solution: string };

export default function MistakeCard(p: Props) {
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const letters = ['A', 'B', 'C', 'D'];

  async function check() {
    setBusy(true); setMessage('');
    const r = await retryMistake(p.id, selected);
    setBusy(false);
    if (!r.ok) { setMessage(r.message); return; }
    setResult({ correct: r.correct, answer: r.answer, solution: r.solution });
  }

  function again() { setResult(null); setSelected(''); setMessage(''); }

  return (
    <article className="space-y-4 rounded border border-slate-200 p-4 dark:border-slate-800">
      <p className="text-sm text-slate-500">
        {p.topic}. Last wrong answer: {p.lastWrong || 'none'}. Retries: {p.retries}.
        {p.resolved && ' Solved.'}
      </p>
      {p.text && <Markdown>{p.text}</Markdown>}
      {p.cardImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.cardImage} alt="Question" loading="lazy" decoding="async" className="max-w-full rounded bg-white" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.diagram && <img src={p.diagram} alt="Question diagram" className="max-w-full rounded bg-white p-2" />}

      {p.type === 'mcq' ? (
        p.cardImage && p.options.every((o) => !o.trim()) ? (
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {p.options.map((_, k) => (
              <button key={k} type="button" role="radio" aria-checked={selected === letters[k]} disabled={!!result}
                onClick={() => setSelected(letters[k])} aria-label={`Option ${letters[k]}`}
                className={`h-11 w-11 rounded-lg border text-base font-semibold ${selected === letters[k]
                  ? 'border-sky-600 bg-sky-50 dark:bg-sky-950' : 'border-slate-300 dark:border-slate-700'}`}>
                {letters[k]}
              </button>
            ))}
          </div>
        ) : (
          <div role="radiogroup" className="space-y-2">
            {p.options.map((o, k) => (
              <button key={k} type="button" role="radio" aria-checked={selected === letters[k]} disabled={!!result}
                onClick={() => setSelected(letters[k])}
                className={`flex w-full items-baseline gap-3 rounded border px-4 py-3 text-left ${selected === letters[k]
                  ? 'border-sky-600 bg-sky-50 dark:bg-sky-950' : 'border-slate-300 dark:border-slate-700'}`}>
                <span className="text-sm text-slate-500">{letters[k]}</span>
                <span className="flex-1"><Markdown>{o}</Markdown></span>
              </button>
            ))}
          </div>
        )
      ) : (
        <label className="block space-y-1">
          <span className="text-sm text-slate-500">Your answer (number)</span>
          <input inputMode="decimal" value={selected} disabled={!!result}
            onChange={(e) => setSelected(e.target.value)}
            className="w-40 rounded border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700" />
        </label>
      )}

      {!result ? (
        <button type="button" onClick={check} disabled={busy || !selected.trim()}
          className="rounded bg-sky-600 px-4 py-2 text-white disabled:opacity-50">
          {busy ? 'Checking' : 'Check answer'}</button>
      ) : (
        <div className="space-y-3">
          <p className={result.correct ? 'text-green-700 dark:text-green-400' : 'text-red-600'}>
            {result.correct ? 'Correct. Moved to solved.' : `Not correct. The answer is ${result.answer}.`}
          </p>
          {result.solution && <Markdown>{result.solution}</Markdown>}
          {!result.correct && (
            <button type="button" onClick={again}
              className="rounded border border-slate-300 px-4 py-2 dark:border-slate-700">Try again</button>
          )}
        </div>
      )}
      {message && <p role="alert" className="text-sm text-red-600">{message}</p>}
    </article>
  );
}
