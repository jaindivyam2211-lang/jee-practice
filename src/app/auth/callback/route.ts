import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error_description') || searchParams.get('error');
  const next = searchParams.get('next') ?? '/';
  const safeNext = next.startsWith('/') ? next : '/';

  // Map raw provider/Supabase errors to friendly codes the login page understands.
  // Never surface PKCE/storage internals to students.
  const friendlyCode = (raw: string) =>
    /pkce|code verifier/i.test(raw) ? 'pkce_failed' : 'auth_callback_failed';

  if (oauthError) {
    console.error('OAuth callback error param:', oauthError);
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(friendlyCode(oauthError))}`
    );
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
    console.error('exchangeCodeForSession error:', error.message);
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(friendlyCode(error.message))}`
    );
  }

  return NextResponse.redirect(
    `${origin}/login?error=${encodeURIComponent('auth_callback_failed')}`
  );
}
