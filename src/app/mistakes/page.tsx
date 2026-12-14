import MistakesClient from './MistakesClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Mistake Notebook | JEE Main 2027 Practice',
  description: 'Your wrong JEE Main practice answers collected by Physics, Chemistry and Mathematics.',
  path: '/mistakes',
  noindex: true,
});

export default async function MistakesPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const sp = await searchParams;
  return <MistakesClient initialSolved={sp?.show === 'solved'} />;
}
