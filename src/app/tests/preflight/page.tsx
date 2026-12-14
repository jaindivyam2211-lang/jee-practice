'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { preflightTest, startTest, type PreflightResult } from '@/app/test/actions';
import { createClient } from '@/lib/supabase/client';
import { Loader2, Check, X } from 'lucide-react';

export const dynamic = 'force-dynamic';

const PREFLIGHT_SECONDS = 15;

function getSearchParam(key: string): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get(key) ?? '';
}

export default function PreflightPage() {
  const router = useRouter();
  const [kind, setKind] = useState(getSearchParam('kind').toLowerCase());
  const [label, setLabel] = useState(getSearchParam('label'));

  const [result, setResult] = useState<PreflightResult | null>(null);
  const [left, setLeft] = useState(PREFLIGHT_SECONDS);
  const [skipped, setSkipped] = useState(false);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Auth gate: kick unauthenticated users to login in this window.
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/login?callback=/tests');
        return;
      }
    })();

    setLeft(PREFLIGHT_SECONDS);
    setSkipped(false);
    setResult(null);
    setFailed(false);
    let cancelled = false;
    preflightTest({ testKind: kind, sourceLabel: label })
      .then((r) => { if (!cancelled) setResult(r); })
      .catch(() => { if (!cancelled) setFailed(true); });
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => { cancelled = true; clearInterval(t); };
  }, [kind, label, router]);

  const checksDone = result !== null;
  const canBegin = checksDone && !failed && (left === 0 || skipped);

  const rows: { label: string; detail: string; warn: boolean }[] = result ? [
    { label: 'Questions loaded', detail: `${result.total} questions`, warn: result.total < 75 },
    { label: 'Options present on every question', detail: result.missingOptions ? `${result.missingOptions} need attention` : 'all present', warn: result.missingOptions > 0 },
    { label: 'Answer keys scorable', detail: result.unscorable ? `${result.unscorable} unscorable` : 'all scorable', warn: result.unscorable > 0 },
    { label: 'Unreadable-symbol placeholders', detail: result.formulaTokens ? `${result.formulaTokens} in Q${result.flagged.slice(0, 12).join(', Q')}${result.flagged.length > 12 ? ` +${result.flagged.length - 12} more` : ''}` : 'none', warn: result.formulaTokens > 0 },
    { label: 'Diagrams linked', detail: `${result.withDiagram} questions have figures`, warn: false },
    { label: 'Out-of-syllabus flags', detail: result.oos > 0 ? `${result.oos} flagged for JEE 2027` : 'none in this paper', warn: false },
  ] : [];

  const begin = () => {
    setSubmitting(true);
    const form = document.getElementById('preflight-form') as HTMLFormElement | null;
    form?.requestSubmit();
  };

  const cleanLabel = label.replace(/^(Mock|PYQ):\s*/i, '');

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 sm:p-6">
      <form id="preflight-form" action={startTest} className="hidden">
        <input type="hidden" name="testKind" value={kind} />
        <input type="hidden" name="sourceLabel" value={label} />
        <button type="submit" aria-hidden="true" />
      </form>

      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Checking your paper</h2>
            <p className="text-sm text-slate-500">{cleanLabel}</p>
          </div>
          <button type="button" onClick={() => window.close()} aria-label="Close"
            className="rounded-full border border-slate-300 p-1.5 dark:border-slate-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-slate-500">Pre-flight check</span>
            <span className="font-mono-nums text-lg font-semibold tabular-nums" aria-live="polite">{left}s</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden="true">
            <div className="h-full rounded-full bg-sky-600 transition-all duration-1000" style={{ width: `${((PREFLIGHT_SECONDS - left) / PREFLIGHT_SECONDS) * 100}%` }} />
          </div>
        </div>

        {failed ? (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            Pre-flight check failed. Please retry, or start anyway if this keeps happening report the paper name.
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {(checksDone ? rows : [{ label: 'Running checks…', detail: '', warn: false }]).map((r) => (
              <li key={r.label} className="flex items-center gap-2">
                {checksDone
                  ? <Check className={`h-4 w-4 shrink-0 ${r.warn ? 'text-amber-600' : 'text-emerald-600'}`} aria-hidden="true" />
                  : <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-600" aria-hidden="true" />}
                <span className="flex-1">{r.label}</span>
                {r.detail && <span className={r.warn ? 'font-medium text-amber-700 dark:text-amber-400' : 'text-slate-500'}>{r.detail}</span>}
              </li>
            ))}
          </ul>
        )}

        <div className="flex gap-2">
          <button type="button" disabled={!canBegin} onClick={begin}
            className="flex-1 rounded-full bg-sky-600 px-4 py-2.5 font-semibold text-white disabled:opacity-50">
            {submitting ? 'Starting…' : canBegin ? 'Begin test' : checksDone ? `Begin in ${left}s` : 'Checking…'}
          </button>
          {checksDone && !failed && left > 0 && !skipped && (
            <button type="button" onClick={() => setSkipped(true)}
              className="rounded-full border border-slate-300 px-4 py-2.5 dark:border-slate-700">Begin now</button>
          )}
        </div>
        <p className="text-xs text-slate-400">
          Auto-corrections safe at render (degree signs, figure images) apply automatically. Anything needing the source PDF is flagged in your results review, never silently invented.
        </p>
      </div>
    </div>
  );
}
