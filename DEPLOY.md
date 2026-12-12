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
8. Open the live address and test: sign up, log in, notes, flashcards, a test,
   results, mistakes, analysis.

To update the live site after any change: `npm run deploy`.

## If something fails
- Login works locally but not live: step 7 is missing or has a typo.
- "Invalid API key" live: redo step 6.
- Pages show errors live: run `npx wrangler tail` and click the page again;
  send the red lines (no keys).
