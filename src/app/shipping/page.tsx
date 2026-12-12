import LegalPage from '@/components/LegalPage';
import { SITE } from '@/lib/site';

export const metadata = { title: 'Delivery Policy' };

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
