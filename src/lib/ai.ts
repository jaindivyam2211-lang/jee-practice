/**
 * Shared helpers for the optional AI explanation feature.
 *
 * Two providers can serve explanations, in this order:
 *  1. Gemini (`GEMINI_API_KEY`) — strongest at JEE maths, needs a key.
 *  2. Cloudflare Workers AI (`AI` binding) — already on the deployment, no key.
 *
 * With neither, the Explain button is simply not rendered.
 */
export type CloudflareEnv = {
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> };
  ASSETS?: { fetch: (r: Request) => Promise<Response> };
};

export async function cloudflareEnv(): Promise<CloudflareEnv | null> {
  try {
    const { getCloudflareContext } = await import('@opennextjs/cloudflare');
    const { env } = await getCloudflareContext({ async: true });
    return env as unknown as CloudflareEnv;
  } catch {
    // Not running inside the Cloudflare worker (plain `next dev`, build, tests).
    return null;
  }
}

export function hasWorkersAi(env: CloudflareEnv | null): boolean {
  return !!env?.AI;
}

export function aiLanguageModel(): string | null {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  return null;
}

/** True when at least one provider can answer, so UI can hide a dead button. */
export async function aiAvailable(): Promise<boolean> {
  if (process.env.GEMINI_API_KEY) return true;
  return hasWorkersAi(await cloudflareEnv());
}
