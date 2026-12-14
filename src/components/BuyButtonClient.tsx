'use client';

import dynamic from 'next/dynamic';

const BuyButton = dynamic(() => import('@/app/pricing/BuyButton'), {
  ssr: false,
  loading: () => <p className="text-slate-500">Loading…</p>,
});

export default BuyButton;
