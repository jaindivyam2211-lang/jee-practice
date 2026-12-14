import LegalPage from '@/components/LegalPage';
import { SITE } from '@/lib/site';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Delivery Policy | JEE Main 2027 Practice',
  description: 'Delivery policy for JEE Main 2027 Practice digital packs — instant access after payment, email confirmations and download availability.',
  path: '/shipping',
});

export default function Shipping() {
  return (
    <LegalPage title="Delivery Policy">
      <p>{SITE.name} sells digital access only. We do not ship any physical goods.</p>
      <ul>
        <li>After a successful payment, your pack unlocks on your account right away.</li>
        <li>If it does not unlock within 30 minutes, log out and in again, then contact {SITE.email} with your payment ID.</li>
        <li>Access is delivered online. Nothing is sent by post or email as a file.</li>
      </ul>
    </LegalPage>
  );
}

