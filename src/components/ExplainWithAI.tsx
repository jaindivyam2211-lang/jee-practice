'use client';

import { useEffect, useState } from 'react';
import Markdown from '@/components/Markdown';
import { Loader2, Sparkles } from 'lucide-react';

const cacheKey = (id: number) => `ai-explanation:${id}`;

export default function ExplainWithAI({ questionId, cached, enabled }: { questionId: number; cached?: string; enabled?: boolean }) {
  const [text, setText] = useState(cached ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Re-opening a question in the same session is instant, even without the DB cache.
  useEffect(() => {
    if (cached) return;
    try {
      const stored = sessionStorage.getItem(cacheKey(questionId));
      if (stored) setText(stored);
    } catch {
      // Private mode or storage disabled: just regenerate.
    }
  }, [cached, questionId]);

  async function run() {
    if (loading) return;
    setLoading(true);
    setError('');
    setText('');
    try {
      const res = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ questionId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || 'Could not generate an explanation right now.');
        return;
      }
      if (!res.body) {
        setError('Could not read the explanation.');
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setText(acc);
      }
      if (!acc.trim()) {
        setError('No explanation came back. Please try again.');
      } else {
        try {
          sessionStorage.setItem(cacheKey(questionId), acc);
        } catch {
          // Storage unavailable: the explanation still shows for this view.
        }
      }
    } catch {
      setError('Network error while generating the explanation. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (!text && !enabled) return null;

  if (text) {
    return (
      <div className="max-w-3xl rounded-lg border border-sky-200 bg-sky-50/50 p-3 dark:border-sky-900 dark:bg-sky-950/30">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-sky-800 dark:text-sky-300">
          <Sparkles className="h-3.5 w-3.5" /> AI explanation · unofficial
        </p>
        <Markdown>{text}</Markdown>
        {loading && <Loader2 className="mt-2 h-4 w-4 animate-spin text-sky-600" />}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={run}
        disabled={loading}
        className="inline-flex items-center gap-2 rounded-full border border-sky-300 bg-white px-4 py-2 text-sm font-medium text-sky-800 transition-all hover:-translate-y-0.5 hover:border-sky-500 hover:shadow-sm disabled:opacity-60 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
        {loading ? 'Writing explanation…' : 'Explain with AI'}
      </button>
      {loading && (
        <div className="max-w-3xl space-y-1.5" aria-hidden="true">
          <div className="h-2.5 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-2.5 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-2.5 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
      )}
      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
