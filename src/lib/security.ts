/**
 * Security helpers for Cloudflare Worker API routes.
 *
 * Provides:
 *   - CORS headers locked to the production domain
 *   - Strict request body validation via Zod
 *   - Consistent error responses
 *   - try/catch wrappers for external API calls
 */
import { z, type ZodSchema } from 'zod';

/** Production origin allowed to call API endpoints. */
const ALLOWED_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL
  ? new URL(process.env.NEXT_PUBLIC_SITE_URL).origin
  : 'https://jee-practice.jee2027.workers.dev';

const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Razorpay-Signature',
  'Access-Control-Max-Age': '86400',
};

/** Handle CORS preflight. */
export function corsPreflight(): Response {
  if (process.env.NODE_ENV === 'development') {
    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { ...corsHeaders, 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
    });
  }
  return new Response(JSON.stringify({}), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Add security + CORS headers to a response. */
export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Razorpay-Signature');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** Validate JSON body against a Zod schema. Returns { data } or a 400 response. */
export function validateBody<T>(
  schema: ZodSchema<T>,
  body: unknown,
): { ok: true; data: T } | { ok: false; response: Response } {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    return {
      ok: false,
      response: new Response(JSON.stringify({ error: `Invalid request: ${issues}` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }),
    };
  }
  return { ok: true, data: result.data };
}

/** Wrap an external API call in try/catch with a clean HTTP error response. */
export async function safeFetch<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  try {
    const res = await fetch(input, init);
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return {
        ok: false,
        response: new Response(
          JSON.stringify({ error: `Upstream error (${res.status}). ${detail.slice(0, 200)}` }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        ),
      };
    }
    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return {
      ok: false,
      response: new Response(
        JSON.stringify({ error: `External service unavailable: ${message}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      ),
    };
  }
}

/** Create a standardized JSON error response with security headers. */
export function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
