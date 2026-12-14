'use client';

import dynamic from 'next/dynamic';

const ExplainWithAI = dynamic(() => import('@/components/ExplainWithAI'), {
  ssr: false,
  loading: () => <p className="text-slate-400 text-xs">Preparing explanation…</p>,
});

export default ExplainWithAI;
