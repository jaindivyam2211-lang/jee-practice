import LegalPage from '@/components/LegalPage';
import { SITE } from '@/lib/site';

export const metadata = { title: 'Contact' };

export default function Contact() {
  return (
    <LegalPage title="Contact">
      <p>For help with your account, payments, refunds or a mistake in the content, write to us.</p>
      <ul>
        <li>Email: {SITE.email}</li>
        {SITE.phone && <li>Phone: {SITE.phone}</li>}
        <li>Operated by: {SITE.owner}</li>
        <li>Address: {SITE.address}</li>
      </ul>
      <p>We reply within 3 working days. Please include the email on your account and, for payments, the payment ID.</p>
    </LegalPage>
  );
}
