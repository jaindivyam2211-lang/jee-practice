import Link from 'next/link';
import { SITE } from '@/lib/site';

const links = [
  ['/terms', 'Terms'], ['/privacy', 'Privacy'], ['/refund', 'Refunds'],
  ['/shipping', 'Delivery'], ['/contact', 'Contact'],
];

export function Footer() {
  return (
    <footer className="mx-auto max-w-5xl border-t border-slate-200 px-4 py-6 text-sm text-slate-500 dark:border-slate-800 sm:px-6">
      <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="hover:text-sky-600 dark:hover:text-sky-400">{label}</Link>
        ))}
      </nav>
      <p className="mt-3">{SITE.name}. Not affiliated with NTA or any exam authority.</p>
    </footer>
  );
}
