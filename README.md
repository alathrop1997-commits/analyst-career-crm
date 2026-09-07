# Analyst Career CRM — Vercel website

A growing U.S. + Canada career CRM for Data Analysts, Business Analysts, BI/reporting professionals, operations analysts, data governance, PMO/project analysts, process improvement and adjacent roles.

## What changed in v2
- Every shared Contact, Company and Recruiting Firm has an **Audit** date showing when it entered the CRM.
- No Notes fields.
- Neutral shared directory language throughout.
- Contacts now support recruiter, talent acquisition, hiring leader, analytics/data leader, business/operations leader and professional contact types.
- Sector filters and rotating automated research lanes.
- CSV export from the main tables plus JSON backup/import for each user's local tracking.
- Shared directory refreshes centrally; individual statuses, follow-ups and opportunities stay in each user's browser.

## Automated refresh architecture
`vercel.json` schedules `/api/refresh` every weekday at 14:00 UTC. The function:
1. Reads the current central directory from Vercel Blob.
2. Rotates through three target sectors.
3. Uses the OpenAI Responses API with web search to research current public professional references, employers and recruiting firms in the U.S. and Canada.
4. Rejects duplicates and records without source URLs.
5. Never guesses phone numbers or email addresses.
6. Stamps all new records with the current date in `auditDate`.
7. Writes the merged directory back to Vercel Blob.

## Vercel setup
1. Deploy this folder as a Vercel project.
2. In the project Storage tab, create a **Public Blob** store and connect it to the project. New Vercel Blob connections use OIDC by default.
3. Add `OPENAI_API_KEY` to the Vercel project environment. ChatGPT subscriptions and OpenAI API billing are separate; the refresh function uses API credits.
4. Add a strong random `CRON_SECRET` environment variable so the scheduled refresh endpoint is protected.
5. Redeploy after environment variables/storage are connected. Vercel registers the cron from `vercel.json`.

Optional: set `OPENAI_REFRESH_MODEL`. The default in the code is `gpt-5.6-luna` to keep recurring search costs lower.

## Files
- `public/index.html` — website
- `public/app.js` — client CRM and exports
- `public/styles.css` — presentation
- `public/starter-data.json` — initial shared directory
- `api/data.js` — serves live Blob data, falls back to starter data
- `api/refresh.js` — automated research/dedupe/Audit flow
- `vercel.json` — weekday cron schedule
- `.env.example` — environment settings
