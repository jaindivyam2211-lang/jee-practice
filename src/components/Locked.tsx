import Link from 'next/link';

export default function Locked({ what, need, signedIn, back, message }: {
  what: string; need: 'full' | 'any'; signedIn: boolean; back: string; message?: string;
}) {
  return (
    <div className="max-w-xl space-y-4">
      <Link href={back} className="text-sm text-sky-600 dark:text-sky-400">Back</Link>
      <h1 className="text-3xl font-semibold tracking-tight">{what} are locked</h1>
      <p className="text-slate-600 dark:text-slate-400">
        {message ?? (need === 'full' ? 'Notes for this unit are part of the Full pack.'
          : 'Tests for this unit are part of the PYQ pack and the Full pack.')}
      </p>
      <div className="flex gap-3">
        <Link href="/pricing" className="rounded bg-sky-600 px-4 py-2 text-white">See pricing</Link>
        {!signedIn && <Link href="/login" className="rounded border border-slate-300 px-4 py-2 dark:border-slate-700">Log in</Link>}
      </div>
    </div>
  );
}
