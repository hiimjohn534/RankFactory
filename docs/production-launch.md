# RankFactory production launch

The target is a private operator dashboard that provisions independent public websites, generates reviewed content, schedules updates, and operates calculators. The local MVP is a starting point; this document tracks what can actually run and what remains before the first production website.

## Prepared in this update

- A production Dockerfile, local Compose deployment, and a supervisor for Next plus the persistent worker. The supervisor validates Supabase authentication, an explicit HTTPS origin, and an absolute persistent data path. It stops the sibling process if either service fails.
- A worker that discovers and processes all stored organizations under one global process lock. It recovers interrupted jobs in every organization; it no longer assumes the development organization.
- Persistent daily/weekly draft refresh schedules in Content. Due runs are queued atomically with schedule advancement. Restart recovery avoids duplicate runs. Missed periods are coalesced and busy projects skip an occurrence. Manual edits remain protected. Disabling a schedule prevents future occurrences; already queued jobs use the existing Cancel control.
- Scheduling intentionally refreshes existing template pages. It does not yet generate a sequence of new articles, build or approve a website, or publish updates. Mock providers still generate labeled fixtures. A successful scheduled run invalidates earlier build approval because it creates a new project revision.

## Initial hosting design

For an initial single-operator release, use one always-on Node container with persistent disk for SQLite, build snapshots, and the scheduler. Run the dashboard and worker together in that container so they see the same disk. Keep one replica. Place HTTPS in front of it. A managed Docker web service with persistent storage is one option; a VPS with Docker and a reverse proxy is another. Do not put this filesystem-dependent builder on an ephemeral serverless function or split the processes onto independent disks.

Supabase provides verified operator identity and organization membership. The existing project migrations support future remote storage, but the production container prepared here still uses organization-scoped SQLite. Before hosting multiple operators or replicas, finish Postgres job claiming, remote artifact storage, and distributed locks. Never mount one SQLite file across independent hosts.

Use Cloudflare Workers Static Assets for the generated public sites. The dashboard's publisher will upload immutable approved artifacts, connect explicitly selected domains, and record versions for rollback. Calculators run in each exported site's browser. Domain ownership, certificate readiness, publication validation and an approved production configuration must gate release. The current simulator is not a publisher.

References checked December 7, 2026: [Render persistent disks](https://render.com/docs/disks), [background services](https://render.com/docs/service-types), [Cloudflare static assets](https://developers.cloudflare.com/workers/static-assets/), and [Supabase server authentication](https://supabase.com/docs/guides/auth/server-side).

## Configuration and local container review

Provide the following through a deployment secret store or an untracked local environment file. Do not put keys in chat or source control.

```text
APP_ORIGIN=https://your-dashboard-host.example
SUPABASE_URL=https://your-dedicated-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Then `docker compose up --build` binds only 127.0.0.1:3000 for an HTTPS reverse proxy. The named `rankfactory-data` volume contains all application data. Back it up using a SQLite-consistent backup and preserve referenced build directories. Do not use `docker compose down --volumes` on a live instance. This container package is a deployment foundation, not a claim that live AI or website publication is implemented.

## Remaining release work

1. Choose the dashboard hostname, hosting budget and content approval policy. Create a dedicated Supabase project after its cost is reviewed; the two currently connected projects are inactive and unrelated. Provision an operator and membership without enabling public self-assignment.
2. Email/password sign-in, refresh, logout and server-controlled HttpOnly cookies are implemented and tested locally. Create the operator user, provision membership, and verify hosted sign-in against the dedicated project. Render must use a **Web Service**; a Private Service has only an internal address and cannot be opened from your browser. Keep fixture sites and the private dashboard noindex even when the dashboard itself has a public HTTPS address.
3. Add a real AI provider and research/source ingestion. Store reviewed evidence and new article topics, generation history, actual API usage and budget caps. Scheduled articles need unique URLs, source validation and content review; template regeneration alone is insufficient.
4. Add per-site production configuration separate from fixtures. Validate rates, directory listings, local facts, privacy/referral terms and calculator assumptions. Preserve fixture noindex behavior. A production artifact must pass the production gate before it can be indexed.
5. Implement Cloudflare publication, custom domains/TLS, deployment history, rollback and verified production-only indexing. App-specific least-privilege credentials are needed; a tool connection in this chat does not provide credentials to a hosted dashboard.
6. Connect quote intake and delivery with consent, abuse protection, storage and actual delivery status. Add monitoring, provider error alerts and a restore test.
7. Launch one real site end-to-end, then enable its approved content schedule. Increase volume only after measuring cost, lead delivery and content usefulness. Search rankings and rental income are not guaranteed by publishing or scheduling content.

## Connected account inspection

Cloudflare access and active zones were confirmed read-only. Supabase listed MushroomCoA and WhatTheCloud as inactive; neither was changed. No cloud resources, DNS records, paid API requests or public deployments were created by this update.
