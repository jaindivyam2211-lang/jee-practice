import LegalPage from '@/components/LegalPage';
import { SITE } from '@/lib/site';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Privacy Policy | JEE Main 2027 Practice',
  description: 'Privacy policy for JEE Main 2027 Practice — what account and test data we store, how Razorpay payments are processed, and your choices.',
  path: '/privacy',
});

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>This explains what {SITE.name} collects and why. We keep it to what the site needs.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Login details: your email address and, if you use Google login, the name and email Google shares.</li>
        <li>Your study activity: test attempts, answers, scores, time per question and mistakes you mark.</li>
        <li>Payment status: whether you have paid and for which pack. Card, UPI and bank details go to Razorpay, not to us.</li>
        <li>Basic technical data your browser sends, such as IP address, which hosting providers keep in logs.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To run your account, save your progress and show your results and analysis.</li>
        <li>To give access to what you paid for.</li>
        <li>To fix problems and keep the site secure.</li>
      </ul>
      <p>We do not sell your data and we do not show ads.</p>
      <h2>Who handles it</h2>
      <p>Supabase stores accounts and data. Cloudflare hosts the site. Razorpay processes payments. Each handles data under its own policies.</p>
      <h2>Cookies</h2>
      <p>We use cookies only to keep you logged in and to remember your light or dark theme.</p>
      <h2>Students under 18</h2>
      <p>If you are under 18, please use the site with a parent or guardian&apos;s knowledge. A parent or guardian can write to us to see or delete a child&apos;s data.</p>
      <h2>Your choices</h2>
      <p>You can ask us to show, correct or delete your data by writing to {SITE.email}. Deleting your account removes your progress.</p>
      <h2>Security</h2>
      <p>Your data is protected with access controls and encrypted connections, but no system is perfectly secure.</p>
      <h2>Contact</h2>
      <p>{SITE.owner}, {SITE.address}, {SITE.email}</p>
    </LegalPage>
  );
}

