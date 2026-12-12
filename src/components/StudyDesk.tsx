'use client';

import { useEffect, useState } from 'react';

const MODES = { focus: 25 * 60, break: 5 * 60 } as const;
const TASKS = ['Read one unit of notes', 'Flip 10 flashcards', 'Take one timed test'];

export default function StudyDesk() {
  const [mode, setMode] = useState<keyof typeof MODES>('focus');
  const [left, setLeft] = useState<number>(MODES.focus);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState<boolean[]>(TASKS.map(() => false));

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => { if (left === 0) setRunning(false); }, [left]);

  const pick = (m: keyof typeof MODES) => { setMode(m); setLeft(MODES[m]); setRunning(false); };
  const total = MODES[mode];
  const R = 52, C = 2 * Math.PI * R;
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const count = done.filter(Boolean).length;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/70">
      <p className="text-sm text-slate-500">Today&apos;s study desk</p>
      <div className="mt-3 flex gap-2" role="group" aria-label="Timer mode">
        {(['focus', 'break'] as const).map((m) => (
          <button key={m} type="button" onClick={() => pick(m)} aria-pressed={mode === m}
            className={`rounded-full px-3 py-1 text-sm transition-colors ${mode === m ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}>
            {m === 'focus' ? 'Focus 25' : 'Break 5'}
          </button>
        ))}
      </div>
      <div className="my-5 flex items-center gap-6">
        <div className="relative h-32 w-32 shrink-0" role="timer" aria-label={`${mm} minutes ${ss} seconds left`}>
          <svg viewBox="0 0 120 120" className="-rotate-90">
            <circle cx="60" cy="60" r={R} fill="none" strokeWidth="8" className="stroke-slate-200 dark:stroke-slate-800" />
            <circle cx="60" cy="60" r={R} fill="none" strokeWidth="8" strokeLinecap="round"
              className="stroke-sky-600 transition-[stroke-dashoffset] duration-1000 ease-linear dark:stroke-sky-400"
              strokeDasharray={C} strokeDashoffset={C * (1 - left / total)} />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center font-serif text-2xl tabular-nums">{mm}:{ss}</span>
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => setRunning(!running)}
            className="rounded-full bg-sky-600 px-5 py-2 text-white transition-transform hover:scale-105 active:scale-95">
            {running ? 'Pause' : left === 0 ? 'Done' : 'Start'}</button>
          <button type="button" onClick={() => pick(mode)} className="text-sm text-slate-500 hover:text-sky-600">Reset</button>
        </div>
      </div>
      <ul className="space-y-2">
        {TASKS.map((t, i) => (
          <li key={t}>
            <label className="flex cursor-pointer items-center gap-3">
              <input type="checkbox" checked={done[i]} className="h-4 w-4 accent-sky-600"
                onChange={() => setDone(done.map((d, k) => (k === i ? !d : d)))} />
              <span className={`transition-all ${done[i] ? 'text-slate-400 line-through' : ''}`}>{t}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-slate-500" aria-live="polite">{count === 3 ? 'All done. Nice work.' : `${count} of 3 done`}</p>
    </div>
  );
}
