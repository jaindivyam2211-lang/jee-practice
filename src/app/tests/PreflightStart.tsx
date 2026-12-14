'use client';

import Link from 'next/link';
import { PlayCircle } from 'lucide-react';

export default function PreflightStart({ kind, label, resumeId }: { kind: string; label: string; resumeId?: string }) {
  if (resumeId) {
    return (
      <Link href={`/test/attempt/${resumeId}`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white transition-transform hover:-translate-y-0.5 hover:bg-emerald-600">
        <PlayCircle className="h-4 w-4" /> Resume
      </Link>
    );
  }

  const cleanLabel = label.replace(/^(Mock|PYQ):\s*/i, '');
  const url = `/tests/preflight?kind=${encodeURIComponent(kind)}&label=${encodeURIComponent(label)}`;

  return (
    <button type="button" onClick={() => window.open(url, '_blank')}
      className="rounded-full bg-sky-600 px-4 py-1.5 text-sm text-white transition-transform hover:-translate-y-0.5 hover:shadow">
      Start
    </button>
  );
}
