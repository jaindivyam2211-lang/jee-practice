'use client';

import { useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/contrib/mhchem';
import { createClient } from '@/lib/supabase/client';

type Card = { id: number; front: string; back: string };

export default function FlashcardDeck({
  cards, signedIn, initialRevise,
}: { cards: Card[]; signedIn: boolean; initialRevise: number[] }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [revise, setRevise] = useState(new Set(initialRevise));
  const [error, setError] = useState('');
  const card = cards[i];
  const marked = revise.has(card.id);

  const go = (d: number) => { setI((i + d + cards.length) % cards.length); setFlipped(false); };

  async function toggle() {
    const next = !marked;
    setError('');
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError('Log in to save this.'); return; }
    const { error: e } = await supabase.from('flashcard_progress').upsert(
      { user_id: user.id, flashcard_id: card.id, needs_revision: next, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,flashcard_id' }
    );
    if (e) { setError('Could not save. Try again.'); return; }
    const s = new Set(revise);
    if (next) s.add(card.id); else s.delete(card.id);
    setRevise(s);
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Card {i + 1} of {cards.length}</p>
      <button type="button" onClick={() => setFlipped(!flipped)} aria-label="Flip card"
        className="flex min-h-56 w-full items-center justify-center rounded-lg border border-slate-300 p-6 text-center text-lg dark:border-slate-700">
        <div className="[&_.katex-display]:overflow-x-auto">
          <p className="mb-2 text-xs text-slate-500">{flipped ? 'Answer' : 'Question'}</p>
          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
            {flipped ? card.back : card.front}
          </ReactMarkdown>
        </div>
      </button>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => go(-1)} className="rounded border border-slate-300 px-4 py-2 dark:border-slate-700">Previous</button>
        {signedIn ? (
          <button type="button" onClick={toggle} aria-pressed={marked}
            className={`rounded px-4 py-2 ${marked ? 'bg-sky-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
            {marked ? 'Marked to revise' : 'Revise again'}
          </button>
        ) : (
          <Link href="/login" className="text-sm text-sky-600 dark:text-sky-400">Log in to save cards</Link>
        )}
        <button type="button" onClick={() => go(1)} className="rounded border border-slate-300 px-4 py-2 dark:border-slate-700">Next</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
