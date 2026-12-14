import LegalPage from '@/components/LegalPage';
import { SITE } from '@/lib/site';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Terms & Conditions | JEE Main 2027 Practice',
  description: 'Terms and conditions for using JEE Main 2027 Practice — accounts, one-time packs, acceptable use, refunds and service availability.',
  path: '/terms',
});

export default function Terms() {
  return (
    <LegalPage title="Terms and Conditions">
      <p>{SITE.name} is run by {SITE.owner} ({SITE.address}). By creating an account or using the site, you agree to these terms.</p>
      <h2>What we provide</h2>
      <p>Online study material for JEE Main: notes, practice tests, results and analysis. It is for your personal revision only.</p>
      <h2>Your account</h2>
      <ul>
        <li>Give correct details and keep your login private.</li>
        <li>If you are under 18, use the site with the knowledge of a parent or guardian.</li>
        <li>You are responsible for what happens under your account.</li>
      </ul>
      <h2>Using the content</h2>
      <ul>
        <li>Do not copy, share, resell or publish our notes, questions, solutions or tests.</li>
        <li>Do not share your paid access with others or try to get around payment or limits.</li>
        <li>Do not attack, overload or try to break into the site.</li>
      </ul>
      <h2>Accuracy and results</h2>
      <p>We work to keep content correct, but mistakes can happen. Use the report option or contact us if you find one. We do not promise any rank, score or admission. Always check the official exam notice for syllabus and rules.</p>
      <h2>Payments</h2>
      <p>Paid packs are one-time payments in Indian rupees, shown before you pay. Payments are handled by Razorpay. Refunds are covered in our Refund Policy.</p>
      <h2>Changes and ending access</h2>
      <p>We may update the site and these terms. We may suspend accounts that break these terms. You can stop using the site at any time.</p>
      <h2>Liability</h2>
      <p>The site is provided as it is. To the extent the law allows, we are not responsible for losses from using it, and our responsibility is limited to the amount you paid for the pack concerned.</p>
      <h2>Law</h2>
      <p>These terms follow the laws of India. Disputes fall under the courts of Delhi, India.</p>
      <h2>Contact</h2>
      <p>{SITE.email}</p>
    </LegalPage>
  );
}

