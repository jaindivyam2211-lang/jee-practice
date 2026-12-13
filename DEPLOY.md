# Deploy to Cloudflare (free plan)

Do these in PowerShell, inside the project folder.

1. Make a free account at dash.cloudflare.com.
2. `npm install`
3. `npx wrangler login` (a browser tab opens; click Allow)
4. Check `.env.local` has all three Supabase lines. The two NEXT_PUBLIC ones
   are baked into the site when it is built, so they must be correct.
5. `npm run deploy`
   - If asked to register a workers.dev name, pick one (letters and numbers).
   - At the end it prints your live address:
     https://jee-practice.YOURNAME.workers.dev
6. Add the secret key to the live site (paste it when asked; it stays hidden):
   `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY`
7. In Supabase: Authentication > URL Configuration
   - Site URL: your live address
   - Redirect URLs: add `https://jee-practice.YOURNAME.workers.dev/**`
8. Open the live address and test: sign up, log in, notes, a test,
   results, mistakes, analysis.

To update the live site after any change: `npm run deploy`.

## AI explanations (optional)

Results pages show **Explain with AI** on questions that have no official
worked solution. It uses whichever of these is configured:

1. **Cloudflare Workers AI** — already wired up with `"ai": { "binding": "AI" }`
   in `wrangler.jsonc`, so it works on the deployment with no extra key.
   The free allocation is ~10,000 neurons/day (about 200 explanations).
   Model: `@cf/mistralai/mistral-small-3.1-24b-instruct` (vision).
2. **Gemini** — set `GEMINI_API_KEY` (or `npx wrangler secret put GEMINI_API_KEY`)
   and it takes priority; `gemini-2.5-flash` is faster and stronger on maths.

With neither, the button is hidden and results show the plain answer key.

Optional but recommended — makes repeat views instant:

1. Supabase > SQL Editor > paste `supabase/ai_explanations.sql` > Run.
2. Without this table the feature still works; it just re-generates every view.

## If something fails
- Login works locally but not live: step 7 is missing or has a typo.
- "Invalid API key" live: redo step 6.
- Pages show errors live: run `npx wrangler tail` and click the page again;
  send the red lines (no keys).
