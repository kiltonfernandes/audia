# Audia architecture

## Goals

Audia should remain inexpensive to start, able to scale by separating structured editorial data from large media files, and usable by MCP-capable assistants without exposing another account's data. The repo contains application code and schema only; it does not contain users' podcasts, credentials, or demonstration records.

## Request and storage paths

```text
Browser ── Next.js / Vercel ── Turso (programs, episodes, stages, metadata)
   │                 ├────── OpenRouter (server-side editorial generation)
   ├─ restricted upload token ─ Box (private audio)
   └─ signed multipart URLs ─ Cloudflare R2 (private audio and images)

MCP client ── /api/mcp + per-user Audia bearer key ── Turso / short-lived file links
```

### Web application

Next.js App Router and TypeScript handle server-rendered pages, authenticated server actions, and API routes. This fits the calendar, forms, integrations, and Vercel deployment. Rust is not used for these workflows: it would add a second runtime without improving ordinary CRUD or network-bound storage operations. Revisit Rust if Audia adds CPU-intensive waveform analysis, transcoding, or batch audio processing; those tasks should run in a separate worker rather than inside a Vercel request.

### Structured data

Turso/libSQL stores accounts and structured editorial records. Drizzle owns the schema and checked-in SQL migrations. The local database path is `.local/audia.db`; both it and all database files are ignored by Git. Production URLs and tokens are supplied as Vercel environment variables. There is no seed or demo-data script.

### Media storage

When Box is configured, audio uploads go directly to the Box service account. The server exchanges its service token for a folder-bound upload token and signs a receipt for the episode, file name, and size. It verifies the resulting Box file before saving a reference in Turso. Signed download URLs are issued after checking episode ownership.

Cloudflare R2 stores private audio and image objects. Audia authorizes a signed multipart upload per owned episode, then the browser sends chunks directly to R2. This avoids proxying large files through Vercel Functions. The database stores the media kind, object key, and display filename; it does not store the audio bytes. MCP file tools return a signed URL with a five-minute lifetime.

Configure R2 bucket CORS for the exact app origin, permit `PUT`, and expose `ETag`; the browser needs each part's ETag to complete the multipart upload. Grant the R2 key only the required bucket permissions. Configure cleanup for abandoned multipart uploads in the bucket lifecycle settings.

### AI

OpenRouter calls happen only on the server. The API key never reaches a browser bundle. The current pauta generator uses program instructions and the episode theme; it does not fetch or validate news links. AI output should be reviewed by the producer before recording.

### MCP

`/api/mcp` implements stateless Streamable HTTP with a separate bearer key for each Audia user. Audia stores only SHA-256 key hashes and offers revocation. Tools are read-only and explicitly scope every query to the key owner. File access is provided with short-lived URLs. Adding write tools requires explicit product design and authorization checks first.

## Vercel checklist

1. Import the repository as a Next.js project and set the production app URL.
2. Add Turso URL/token, Better Auth secret/URL, R2 credentials/bucket, OpenRouter key/model, and `APP_URL` to the appropriate Vercel environments.
3. Run the checked-in Drizzle migration against the empty Turso database (`npm run db:migrate`) before opening the app.
4. Configure the R2 CORS rule for the deployed Audia origin and test a signed upload/download from the app.
5. Sign up, create an MCP key in Audia settings, and connect an MCP client to `/api/mcp` with that bearer key.

Vercel does not need a custom `vercel.json` for this Next.js app. The Vercel Hobby plan is limited to personal, non-commercial use; choose a plan that matches how Audia will be used. Free storage and database tiers have usage caps and can incur charges after their included allowances, so monitor usage before uploading a large archive.

Current starting allowances: Turso Free lists 5 GB storage, 500 million row reads, and 10 million row writes per month; Cloudflare R2 Standard includes 10 GB-month, 1 million Class A and 10 million Class B operations monthly, with egress free. OpenRouter's `openrouter/free` router has $0 token pricing, but free model availability and provider limits vary. Check the linked vendor pricing pages before relying on a particular quota.

## Known next steps

- Add database-backed editing/saving for generated pauta, episode descriptions, mentions, and program settings.
- Add upload cleanup, per-user quotas, and clearer retries for failed multipart uploads.
- Add rate limits and audit logging to MCP and AI endpoints before broad public exposure.
- Implement publishing integrations only after the publishing workflow is designed.
- Add account recovery/email verification configuration before onboarding users beyond the owner.
