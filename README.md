# Audia

Audia is a podcast production workspace for planning, recording, editing, and publishing episodes. Its first application baseline turns the approved calendar prototype into a real web app with an empty database and integrations that can be connected through Vercel environment variables.

## Product direction

- Keep the workspace clean, minimal, and focused on the production calendar.
- Support 3-day, 1-week, 2-week, month, 3-month, 6-month, and year views.
- Provide light, dark, high-contrast light, and high-contrast dark appearance modes. High-contrast light is the default.
- Track each episode through pauta, recording, editing, and publication, with dates when stages are completed.
- Keep the Audia interface and adapt the Snakepit Producer Room workflows to it.
- Use TypeScript for the web product and Rust only when a performance-sensitive audio-processing component benefits from it.

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for the service boundaries, data flow, deployment notes, and known integration setup requirements.

| Responsibility | Service / technology |
| --- | --- |
| Web app and server actions | Next.js App Router, React, TypeScript |
| Database and migrations | Turso (libSQL) with Drizzle ORM |
| Sign-in and sessions | Better Auth |
| Episode audio and images | Box for audio when configured. Generated covers use Cloudflare R2 or Box when R2 is unavailable. |
| Editorial AI | OpenRouter, server-side only |
| Agent integrations | Audia's authenticated, read-only MCP endpoint |
| Hosting target | Vercel |

All services except framework and schema tooling require user-provided credentials. No database records, programs, episodes, sample media, or API secrets are committed.

## Free start and growth

- Turso's current Free plan includes 5 GB of storage, 500 million row reads, and 10 million row writes each month; it also caps the number of databases. See [Turso pricing](https://turso.tech/pricing).
- Cloudflare R2 Standard currently includes 10 GB-month of storage, 1 million Class A operations, and 10 million Class B operations per month. R2 egress is free, and usage above the allowance is billed. See [R2 pricing](https://developers.cloudflare.com/r2/pricing/).
- OpenRouter's `openrouter/free` router costs $0 per token and chooses a currently available free model. Free providers can be rate-limited or unavailable, so set a paid model later if the editorial flow needs consistent response quality or capacity. See [OpenRouter free models](https://openrouter.ai/collections/free-models/).
- Vercel Hobby is free for personal, non-commercial use; a commercial podcast product requires a plan that permits its use. See [Vercel Hobby](https://vercel.com/docs/plans/hobby).

These allowances are enough to start prototyping real workflows, but “free” is quota-based rather than unlimited. Monitor usage as the audio archive grows.

## Local development

Requirements: Node.js 20.9+ and npm.

```bash
npm install
Copy-Item .env.example .env.local
npm run db:migrate
npm run dev
```

The local database is created at `.local/audia.db` and starts empty. `drizzle/` contains the checked-in schema migration. For local sign-in, set a long random `BETTER_AUTH_SECRET` in `.env.local`; do not commit it.

Useful commands:

```bash
npm run dev
npm run typecheck
npm run lint
npm run build
npm run db:generate
npm run db:migrate
npm run db:studio
```

`db:generate` creates a migration from the schema. Review and commit that SQL when changing the schema. `db:migrate` applies pending migrations to the database configured in the environment.

## Environment variables

Copy `.env.example` to `.env.local` for local development. In Vercel, create the same variables in Project Settings → Environment Variables. Use production credentials there; never put secret values in GitHub.

| Variable | Purpose |
| --- | --- |
| `TURSO_DATABASE_URL` | Turso `libsql://` database URL. Local default is `file:.local/audia.db`. |
| `TURSO_AUTH_TOKEN` | Turso database access token; blank for local file DB. |
| `BETTER_AUTH_SECRET` | Random secret used to sign sessions; use at least 32 random bytes. |
| `BETTER_AUTH_URL` | Canonical Audia app URL, including scheme. Audia can use the Vercel system URL when this is unset. |
| `RESEND_API_KEY` | Server-only Resend sending key for password recovery. |
| `AUTH_EMAIL_FROM` | Verified Resend sender, for example `Audia <audia@your-domain>`. The default test sender is `onboarding@resend.dev`. |
| `BOX_CLIENT_ID` | Client ID of the Box server app used for audio. |
| `BOX_CLIENT_SECRET` | Secret for the Box server app. |
| `BOX_ENTERPRISE_ID` | Box enterprise ID from the app details. |
| `APP_URL` | Public app URL sent to OpenRouter and used in integration links. |
| `R2_ACCOUNT_ID` | Cloudflare account ID for the R2 S3 endpoint. |
| `R2_ACCESS_KEY_ID` | R2 service access key with access only to the Audia bucket. |
| `R2_SECRET_ACCESS_KEY` | Secret for that R2 service key. |
| `R2_BUCKET_NAME` | Private bucket for episode media. |
| `OPENROUTER_API_KEY` | Server-side key for AI-assisted editorial generation. |
| `OPENROUTER_MODEL` | OpenRouter model identifier; default is `openrouter/free`. |

### Turso setup

Create an empty Turso database, configure its URL and token, then run `npm run db:migrate`. Audia does not seed any records. Database schema changes should go through Drizzle migrations.

The `snakepit_` tables reproduce the public application schema from Snakepit Producer Room at commit `9127bab`. Audia keeps its own sign-in, ownership and episode tables. Snakepit arrays and JSON use JSON text, dates use ISO strings, and timestamps use Unix milliseconds. Intro, outro and other show-specific text defaults are generic. PostgreSQL access policies, functions, triggers and the GIN index are specific to the source database and are not part of this structural migration.

Production sign-in requires `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `BETTER_AUTH_SECRET`. Use Vercel's system environment variables or supply `BETTER_AUTH_URL` explicitly. Save production variables before deploying. OpenRouter and R2 can be connected after the first login.

### Password recovery

Add `RESEND_API_KEY` to the production environment and redeploy. With the default test sender, use your Resend account email on the Audia test account. To send to other addresses, verify a sender domain in Resend and set `AUTH_EMAIL_FROM` to an address on that domain. Recovery links expire after 30 minutes and can be used once. Resetting the password revokes existing sessions.

### R2 setup

Create a private R2 bucket and a service key scoped to that bucket. Audia sends multipart file parts directly from the browser to R2 using short-lived signed URLs; large audio files do not pass through Vercel Functions. Configure bucket CORS to allow the deployed Audia origin to `PUT` objects and expose the `ETag` response header. Keep the bucket private: downloads use short-lived signed URLs.

### Box audio setup

Create a [Box server app using Client Credentials Grant](https://developer.box.com/guides/authentication/client-credentials/client-credentials-setup), keep app-only access, and grant file read and write scopes. Add the Audia origin, such as `https://audia-black.vercel.app`, to the Box app's CORS settings. Add `BOX_CLIENT_ID`, `BOX_CLIENT_SECRET`, and `BOX_ENTERPRISE_ID` to Vercel and deploy. Box audio uploads use the service account's private `Audia` folder and accept files up to 250 MB. Select **Áudio** in an episode to upload or download a file.

### OpenRouter

Set `OPENROUTER_API_KEY` as a server-side secret in Vercel. In **Configurações → Endpoints de IA**, enter an OpenRouter model ID and the official Chat Completions URL for each research or writing endpoint. The form also accepts the base URL `https://openrouter.ai/api/v1`. Both queues use `https://openrouter.ai/api/v1/chat/completions` and the same server-side credential. Use the arrows to change the order in which active endpoints are tried. The writing queue falls back to `OPENROUTER_MODEL` while empty. See the [OpenRouter Chat Completions API](https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion).

Use **Pesquisar com IA** in **Pesquisa e insumos** to run the research queue and review the returned sources. Save the research to include it in the next pauta draft. The writing queue also handles episode descriptions and mentioned items.

### Automatic editorial production

Set **Produção automática** and the ready-pauta target under **Programas**. Vercel Workflow runs research, pauta, and description in the background and Turso checkpoints each step. New episodes are processed in production-date order until the program reaches its target of ready, unrecorded pautas. Completing a recording frees a place. Target `0` processes the whole queue. A theme change automatically prioritizes regeneration for the affected episode. The episode screen shows the current step and offers a retry if it fails. See [Vercel Workflows](https://vercel.com/docs/workflows).

### Snakepit workflows in Audia

| Workflow | In Audia | Remaining work for feature parity |
| --- | --- | --- |
| Workspace and navigation | Calendar as the home screen, list and stage board, search, combined filters and grouping. | Operational totals and history with hierarchical period navigation. |
| Programs and queue | Program setup, weekly cadence, segways, prompt blocks, album batches, news cards, theme and date editing, stage dates, Spotify-linked date protection, ready-pauta buffer and refill. | Configurable elements and batch modes, program duplication and removal, extra editions, reserve items, calendar restructuring, numbering and publication conflict reconciliation. |
| Editorial production | Editable pauta, description and mentions, AI drafts, Markdown preview and HTML export, research query, sources, editorial direction and fact sheet. | Suggested titles, manual next-pauta workflow, selective regeneration, async processing, checkpoints, prompt chains, content version history and package export. |
| Images | Image search links, program cover templates, PNG composition, cover storage and public image links. Description images appear in the preview and HTML export. | Automatic cover generation and batch image selection. |
| Recording | Microphone recording, local recovery, preview, download and raw attachment. | Voice processing in the recorder, timeline cuts and undo, transcript-assisted cleanup and automatic handoff to mastering. |
| Rivaldo and audio | Raw and final track attachments through Box or configured object storage. | Multi-track mastering, BGM library and genre matching, presets, render logs and reports, batch processing and weekly summaries. |
| Publication | Production stage tracking and manual destination links, including Spotify and Spotify for Creators. | Package handoff and conflict resolution between publication dates and calendar changes. |
| Settings and operations | Program cadence and prompts, appearance, OpenRouter research and writing queues with endpoint testing, storage and MCP. | Editorial tone and audits, banned terms, prompt inheritance, recorder and BGM settings, job controls, trace views and automated cleanup. |

## MCP

Audia exposes `POST /api/mcp` as a stateless Streamable HTTP MCP server. Sign in to Audia, open **Configurações e integrações**, create a named connection key, then configure your MCP client with the endpoint and the generated bearer token. The secret is shown once; only its SHA-256 hash is stored, and each key can be revoked.

Available tools are read-only:

- `list_podcasts`
- `search_episodes`
- `get_episode_files` (returns private download links that expire after five minutes)

Each key can access only the owner account's content. MCP is an optional agent interface; regular Audia upload and editing workflows use the app directly.

## Prototype archive

The self-contained design iterations remain under [`prototypes/`](prototypes/). They are historical references and are not part of the Next.js route tree or production UI.

## Change log

Add each meaningful change at the top of this log, in release-note style, with its date and a concise summary.

### 2026-11-30 — Episode cover in the sidebar

- Display the latest saved episode cover above the first tab and keep it visible across the episode details.
- Configure title templates per program with episode, program, date, and technical-sheet genre variables.
- Added a program logo picker, cover mode, and color swatches to the program settings.
- Added a clipboard fallback for copying the episode description as HTML.

### 2026-11-30 — Episode covers and description images

- Added the Heavynauta cover workflow with image search, source URL, preview, 3,000 × 3,000 PNG generation, storage, and download.
- Added per-program cover settings and a single save for the cover source and description image URLs. Description previews and HTML exports include the logo, band image, and description cover.
- Replaced manual image uploads in the episode editor with the link-based flow.

### 2026-11-30 — Configurable episode description prompt

- Added a separate description prompt in **Configurações → System prompt** for manual and automatic drafts.

### 2026-11-30 — Background editorial production and OpenRouter progress

- Added per-program automation and a ready-pauta buffer, with refill when recording is completed and regeneration when the theme changes.
- Saved research, pauta, and description as separate background steps and added progress and recovery to the episode screen.
- Added a shared progress dialog to manual OpenRouter research, writing, and endpoint tests.
- Added episode deletion from the overview, with confirmation and buffer refill.

### 2026-11-30 — Episode research prompt settings

- Added **Configurações → System prompt** to customize the episode research instructions and switch each input on or off.
- Enabled fields can inform the AI research. Disabled fields are hidden from the episode form and excluded from its OpenRouter research request.

### 2026-11-30 — Simplified OpenRouter configuration

- Reduced OpenRouter endpoint settings to the model ID and request URL, with a single server-side Vercel secret.
- Added queue reorder controls and routed existing models through the official Chat Completions URL.

### 2026-11-30 — Episode scheduling and OpenRouter queues

- Replaced the album topic fields with a single band and album input and added source shortcuts for releases and news.
- Schedule new episodes on the next free date in their program cadence, starting today or at the program start date.
- Added OpenRouter endpoint settings for research and writing, with priority, connection tests, and fallback between enabled endpoints.

### 2026-11-29 — Episode research

- Added research, source notes, editorial direction and a fact sheet. The saved inputs feed the next pauta draft.

### 2026-11-29 — Editorial workspace and recording

- Added the stage board, episode list, search and combined filters, and stacked the two-week calendar.
- Added album scheduling in batches while respecting the program's cadence and existing dates.
- Added editable editorial text, draft generation, image links and HTML export, plus publication links.
- Added program editing and browser recording with local recovery and attachment as raw audio.

### 2026-11-29 — Snakepit Producer Room schema

- Adapted all 17 published Snakepit Producer Room tables to Turso without seeding shows, episodes, accounts or secrets.

### 2026-11-29 — Box episode audio

- Added private Box uploads for raw and final episode audio, including chunked uploads over 50 MB and temporary download links.

### 2026-11-29 — Password recovery

- Added password recovery from the sign-in screen and temporary reset links by email with Resend.

### 2026-11-29 — Production sign-in setup

- Show configuration issues for the variables needed by sign-in and detect an unreachable or unmigrated database.
- Resolve the authentication URL from Vercel system variables when no explicit URL is configured.

### 2026-11-29 — v0.2.0 application foundation and integrations

- Replaced the root-level standalone HTML prototype with a Next.js 16 App Router and TypeScript application. Archived the approved v1.2–v1.6 prototypes under `prototypes/`.
- Added empty-first Turso/libSQL schema and Drizzle migrations for accounts, programs, episode stages, editorial content, assets, and MCP keys. No sample rows or seeded user data are included.
- Added Better Auth sign-in, program and episode creation, generated episode title conventions, stage completion history, calendar views, filters, and appearance modes.
- Added private Cloudflare R2 multipart uploads and expiring file links for episode images and audio.
- Added server-side OpenRouter pauta generation and an owner-scoped, read-only MCP endpoint for programs, episodes, and temporary asset links.
- Documented local setup, Vercel environment variables, R2 CORS, Turso migrations, and MCP connection setup.

### 2026-11-29 — v1.6 episode workspace prototype

- Added a completion timeline for Pauta, Gravação, Edição, and Publicação, plus the episode description, mentioned items, and image sections.
- Expanded Editorial e pauta with an editable pauta concept, segways, program prompts, and preview/copy controls.
- Kept the left-side section list and right-side detail layout. Audio and Publication remained prototype placeholders.

### 2026-11-29 — v1.5 episode workspace and automatic titles

- Added an episode workspace organized into Overview, Editorial and pauta, Audio, and Publication sections.
- Removed manual episode title entry. Titles follow `Program · Ep. NN — Theme`.
- Required the news topic and allowed an optional reference URL.

### 2026-11-29 — v1.4 required episode theme and Heavynauta identity

- Set high-contrast light as the default and introduced Heavynauta purple and navy as subtle accents.
- Required a band and album, or a news topic, before creating an episode.
- Continued from program creation directly into its first episode.

### 2026-11-29 — v1.3 program and episode flow

- Added program setup for a name, start date, weekly publishing days, opening/closing segways, and pauta blocks with individual prompts.
- Added episode scheduling based on a program's weekly cadence.

### 2026-11-29 — v1.2 production editorial calendar prototype

- Added calendar views from 3 days through 1 year, stacked two-week view, episode filters, grouping, and appearance mode controls.

### 2026-11-29 — Initial product and design direction

- Defined Audia as a web app supporting podcast production, recording, and publishing.
- Established the clean dashboard direction, appearance modes, and task-appropriate technology choices.
