import PreflightClient from './PreflightClient';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata = pageMetadata({
  title: 'Pre-flight Check | JEE Main 2027 Practice',
  description: 'Pre-flight check before starting your JEE Main 2027 practice test.',
  path: '/tests/preflight',
  noindex: true,
});

export default function PreflightPage() {
  return <PreflightClient />;
}
