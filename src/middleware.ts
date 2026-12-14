import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// NOTE: '/test' is intentionally NOT protected here. The chapter-test landing
// page (/test/[slug]/[unit]) is public and indexable, and the attempt page
// (/test/attempt/[id]) enforces auth server-side itself. Protecting '/test'
// would also have blocked '/tests' and the public landing pages from crawlers.
const PROTECTED_PREFIXES = ['/results', '/mistakes', '/analysis'];

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const { pathname } = request.nextUrl;
  // Segment-boundary match so '/test' protects '/test/...' attempts but NOT the
  // public '/tests' listing (crawlers and logged-out visitors must reach it).
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  // Perf: skip the Supabase auth network call on public routes. Protected routes still
  // refresh/validate the session here; public pages use their own server/client auth reads.
  if (!isProtected) return supabaseResponse;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|diagrams/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
