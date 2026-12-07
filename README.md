# N LUX 359

A responsive homepage and workspace prototype for the N LUX 359 intelligence platform.

## Run locally

Open `index.html` directly, or serve the folder:

```bash
python3 -m http.server 4173
```

Then visit `http://localhost:4173`.

## Application workspace

Open `http://localhost:4173/app.html` for the dashboard and interactive workspace views.

The workspace accepts multiple image and document files in Search and Vision, and multiple
CSV, TSV, or JSON datasets in Data Analytics. Uploaded files are saved in the browser's
IndexedDB document library on that device, where they can be searched, opened, downloaded,
deleted, or attached to a workspace. Clearing browser data removes these files. Files are
not uploaded to Supabase. Workspace settings, research drafts, projects, goals, and learning
progress are saved locally and sync to a signed-in user's Supabase row when cloud settings
are configured. The Creation Studio downloads editable starter files, and Scientific Labs
includes an Ohm's law calculator.

## Production setup

The app uses Vercel serverless functions for the OpenAI API so the OpenAI secret is never
sent to the browser. Supabase Auth protects the workspace database; row-level security
restricts each user to their own workspace.

1. Create a Supabase project and run `supabase/migrations/20261207000000_workspace_data.sql`
   in its SQL editor.
2. In Supabase Authentication settings, enable email sign-in and set the deployed app URL as
   the site URL.
3. Import this repository into Vercel and set these project environment variables:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (public anon key; protected by Supabase row-level security)
   - `OPENAI_API_KEY` (server-only secret; never add it to frontend code)
4. Deploy the Vercel project. The app's Settings view then lets users create accounts or sign
   in to sync workspace data and use AI chat.

The OpenAI chat endpoint currently sends text prompts and the contents of small TXT, Markdown,
CSV, TSV, and JSON attachments. Images, PDFs, and Office files are not sent for AI analysis.
Deep Research source discovery and AI document/image analysis need additional provider
integrations and are not represented as available until configured.