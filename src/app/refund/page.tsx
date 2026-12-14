import LegalPage from '@/components/LegalPage';
import { SITE } from '@/lib/site';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Refund Policy | JEE Main 2027 Practice',
  description: 'Refund and cancellation policy for JEE Main 2027 Practice packs, including the 7-day refund window and how to request a refund by email.',
  path: '/refund',
});

export default function Refund() {
  return (
    <LegalPage title="Refund and Cancellation Policy">
      <p>Our packs are digital and unlock instantly. There is no subscription, so there is nothing to cancel later.</p>
      <h2>When you can get a refund</h2>
      <ul>
        <li>You were charged but did not get access, and we cannot fix it.</li>
        <li>You were charged twice for the same pack.</li>
        <li>Within {SITE.refundWindowDays} days of paying, if you have not taken more than 2 tests or opened more than a small part of the content.</li>
      </ul>
      <h2>When we do not refund</h2>
      <ul>
        <li>After the {SITE.refundWindowDays}-day window, or after substantial use of the pack.</li>
        <li>If your account was closed for breaking the terms, such as sharing access.</li>
      </ul>
      <h2>How to ask</h2>
      <p>Email {SITE.email} from the address on your account with your name and the payment ID from your receipt. We reply within 3 working days.</p>
      <h2>How refunds are paid</h2>
      <p>Approved refunds go back to the original payment method through Razorpay. The time it takes to appear depends on your bank or payment provider.</p>
    </LegalPage>
  );
}

