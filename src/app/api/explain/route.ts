import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { cloudflareEnv, type CloudflareEnv } from '@/lib/ai';
import { corsPreflight, jsonError, withSecurityHeaders } from '@/lib/security';

export const dynamic = 'force-dynamic';

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const WORKERS_AI_MODEL = process.env.WORKERS_AI_MODEL || '@cf/mistralai/mistral-small-3.1-24b-instruct';

type QuestionRow = {
  id: number;
  q_type: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  answer: string;
  card_image_url: string | null;
  diagram_url: string | null;
};

function plain(text: string) {
  return withSecurityHeaders(
    new Response(text, {
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
      },
    }),
  );
}

/** Handle CORS preflight for the explain endpoint. */
export async function OPTIONS() {
  return corsPreflight();
}

function buildPrompt(q: QuestionRow) {
  const options = [q.option_a, q.option_b, q.option_c, q.option_d]
    .map((o, i) => (String(o ?? '').trim() ? `${'ABCD'[i]}. ${o}` : ''))
    .filter(Boolean)
    .join('\n');
  const answer = String(q.answer ?? '').trim();
  const isMcq = q.q_type === 'mcq';
  return [
    'You are a JEE Main tutor. Explain one question for a student who just finished a mock test.',
    'The correct answer is already verified — never contradict it, never change it.',
    'If the question or options are inside an attached image, read them from the image first.',
    '',
    'Write 80–120 words of clear working: the key idea, the 2–3 main steps, why the correct answer follows, and the usual trap.',
    isMcq
      ? 'This is a single-correct MCQ: exactly one option is right. Never call two options correct.'
      : 'This is a numerical question: the answer is a number, not a letter.',
    'Use LaTeX with single $...$ for maths — never \\[...\\] or \\(...\\). No preamble, no headings, no "sure", no restating the question.',
    `Finish with one short line: Answer: ${answer}`,
    '',
    `Question type: ${q.q_type}`,
    q.question_text ? `Question: ${q.question_text}` : 'Question: (read it from the attached image)',
    options ? `Options:\n${options}` : '',
    `Correct answer: ${answer}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Read a public asset without a network round-trip when possible. On Cloudflare
 * the worker fetching its own hostname can loop, so the ASSETS binding is tried
 * first; locally the dev server serves /public normally.
 */
async function loadAsset(request: Request, path: string, env: CloudflareEnv | null) {
  const url = new URL(path.startsWith('/') ? path : `/${path}`, request.url);
  if (env?.ASSETS) {
    try {
      const res = await env.ASSETS.fetch(new Request(url.toString()));
      if (res.ok) {
        return {
          bytes: Buffer.from(await res.arrayBuffer()),
          mime: res.headers.get('content-type') || 'image/png',
        };
      }
    } catch {
      // Fall through to a plain fetch.
    }
  }

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return {
      bytes: Buffer.from(await res.arrayBuffer()),
      mime: res.headers.get('content-type') || 'image/png',
    };
  } catch {
    return null;
  }
}

/** Turn an upstream SSE body into a plain-text stream, keeping the full text for caching. */
function sseToText(
  upstream: ReadableStream<Uint8Array>,
  extract: (payload: unknown) => string,
  onDone: (full: string) => Promise<void>,
) {
  const reader = upstream.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let full = '';

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const s = line.trim();
            if (!s.startsWith('data:')) continue;
            const payload = s.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const text = extract(JSON.parse(payload));
              if (text) {
                full += text;
                controller.enqueue(encoder.encode(text));
              }
            } catch {
              // A partial SSE frame: the next read completes it.
            }
          }
        }
      } catch {
        // Upstream dropped mid-stream: keep whatever was already sent.
      }

      if (full.trim()) await onDone(full.trim());
      controller.close();
    },
  });
}

const geminiText = (payload: unknown) => {
  const candidates = (payload as { candidates?: { content?: { parts?: { text?: string }[] } }[] })?.candidates;
  return candidates?.[0]?.content?.parts?.map((p) => p?.text ?? '').join('') ?? '';
};

const workersAiText = (payload: unknown) => {
  const p = payload as {
    response?: string;
    choices?: { delta?: { content?: string } }[];
  };
  const delta = p?.choices?.[0]?.delta?.content;
  if (typeof delta === 'string') return delta;
  return typeof p?.response === 'string' ? p.response : '';
};

export async function POST(request: Request) {
  let questionId = 0;
  try {
    const body = (await request.json()) as { questionId?: unknown };
    questionId = Number(body?.questionId);
  } catch {
    return jsonError('Invalid request.', 400);
  }
  if (!Number.isInteger(questionId) || questionId <= 0) return jsonError('Invalid question.', 400);

  // Signed-in students only, and only on questions from a test they submitted.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return jsonError('Please sign in again.', 401);

  const admin = createAdminClient();
  const env = await cloudflareEnv();
  const geminiKey = process.env.GEMINI_API_KEY;
  const workersAi = env?.AI;

  if (!geminiKey && !workersAi) {
    return jsonError('AI explanations are not available right now.', 503);
  }

  // Checking the attempt's question list (not just answered rows) keeps Explain
  // available on skipped questions too, which is where students need it most.
  // question_order is jsonb, so the containment test is done in JS (a PostgREST
  // `cs` filter needs hand-written JSON and is easy to get wrong).
  const { data: attempts } = await admin.from('test_attempts')
    .select('id, question_order')
    .eq('user_id', user.id)
    .eq('status', 'submitted')
    .order('submitted_at', { ascending: false })
    .limit(40);
  const allowed = (attempts ?? []).some(
    (a) => Array.isArray(a.question_order) && (a.question_order as number[]).includes(questionId),
  );
  if (!allowed) return jsonError('Explain is available after you submit the test.', 403);

  // Cached explanation: instant. Ignored if the optional table has not been made.
  const { data: cached } = await admin.from('ai_explanations')
    .select('explanation').eq('question_id', questionId).maybeSingle();
  if (cached?.explanation) return plain(cached.explanation);

  const { data: q, error: qErr } = await admin.from('questions')
    .select('id, q_type, question_text, option_a, option_b, option_c, option_d, answer, card_image_url, diagram_url')
    .eq('id', questionId).maybeSingle();
  if (qErr) return jsonError(`Could not load the question: ${qErr.message}`, 500);
  if (!q) return jsonError('Question not found.', 404);

  const row = q as QuestionRow;
  const hasText = String(row.question_text ?? '').trim().length > 0;
  const imagePath = String(row.card_image_url || '')
    || (row.question_text === '' ? String(row.diagram_url || '') : '');
  const hasImage = imagePath.includes('/question-cards/') || imagePath.includes('/question-images/');

  if (!hasText && !hasImage) return jsonError('This question has no readable text or image to explain.', 422);

  // Most questions here only exist inside a card PNG, so the vision model reads
  // the image itself; text questions skip the upload and answer faster.
  const image = hasImage ? await loadAsset(request, imagePath, env) : null;
  if (hasImage && !image && !hasText) return jsonError('Could not load this question image.', 502);

  const prompt = buildPrompt(row);
  const modelName = geminiKey ? GEMINI_MODEL : WORKERS_AI_MODEL;

  const cache = async (text: string) => {
    await admin.from('ai_explanations')
      .upsert({ question_id: questionId, explanation: text, model: modelName }, { onConflict: 'question_id' })
      .then(() => undefined, () => undefined);
  };

  if (geminiKey) {
    const parts: Record<string, unknown>[] = [{ text: prompt }];
    if (image) parts.push({ inline_data: { mime_type: image.mime, data: image.bytes.toString('base64') } });

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:streamGenerateContent?alt=sse&key=${geminiKey}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 420,
          // Thinking off is the single biggest speed win on 2.5 Flash.
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => '');
      return jsonError(`AI service error (${upstream.status}). ${detail.slice(0, 200)}`, 502);
    }

    return withSecurityHeaders(
      new Response(sseToText(upstream.body, geminiText, cache), {
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'no-store',
          'x-accel-buffering': 'no',
        },
      }),
    );
  }

  // Workers AI (free allocation, no extra API key, runs on the same edge).
  const content: unknown[] = [{ type: 'text', text: prompt }];
  if (image) {
    content.push({
      type: 'image_url',
      image_url: { url: `data:${image.mime};base64,${image.bytes.toString('base64')}` },
    });
  }

  const stream = await workersAi!.run(WORKERS_AI_MODEL, {
    messages: [{ role: 'user', content: hasImage ? content : prompt }],
    max_tokens: 420,
    temperature: 0.2,
    stream: true,
  });

  // Workers AI resolves to an SSE ReadableStream when `stream: true`.
  if (!(stream instanceof ReadableStream)) {
    const text = workersAiText(stream) || workersAiText((stream as { result?: unknown })?.result);
    if (!text) return jsonError('The AI model did not return an explanation.', 502);
    await cache(text);
    return plain(text);
  }

  return withSecurityHeaders(
    new Response(sseToText(stream, workersAiText, cache), {
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        'x-accel-buffering': 'no',
      },
    }),
  );
}
