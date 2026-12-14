import { Suspense } from 'react';
import LoginForm from './LoginForm';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Sign In | JEE Main 2027 Practice',
  description: 'Sign in to your JEE Main 2027 practice account to save attempts, mistakes and analysis.',
  path: '/login',
  noindex: true,
});

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading sign-in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
