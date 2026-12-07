# RankFactory

A TypeScript studio for building independent static resource websites, with **Myrtle Beach fence planning** and **garage floor coating** templates. Choose the niche when creating a project from the domain inventory. All rates are illustrative USD fixtures; local requirements are unverified. Website exports have no active referrals or live publication. See the [epoxy pilot setup](docs/epoxy-pilot.md).

## Run

Use Node **22.13+** (tested here with Node 25.8) and pnpm 12.5.1.

```sh
pnpm install
pnpm dev
```

Open <http://127.0.0.1:3000>. `dev` starts the dashboard and persistent worker. Data and immutable builds are stored under `data/`. No credentials are needed. Both processes must use the same absolute `RANKFACTORY_DATA` path when started separately. Do not run multiple workers for one database.

Equivalent direct commands are available after installing dependencies:

```sh
node --import tsx scripts/dev.ts
node --import tsx --test tests/core.test.ts tests/failures.test.ts tests/supabase.test.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/typescript/bin/tsc --noEmit -p apps/dashboard
node apps/dashboard/node_modules/next/dist/bin/next build apps/dashboard --webpack
node node_modules/@playwright/test/cli.js test
```

`pnpm example` creates the fixture project, generates pages and builds it. It deliberately leaves approval to a reviewer. `pnpm test`, `pnpm typecheck`, `pnpm build` and `pnpm test:browser` run verification. Install Chromium first with `pnpm exec playwright install chromium`. The browser suite launches its own server and uses `data/browser-tests`; stop your existing development server before running it.

## Walk through the application

1. **Domains:** add a hostname, or import a CSV with exactly one `domain` header. Review row-level import errors. Entry does not register a domain or prove ownership.
2. Create a project. In **Projects**, review the research; select modules; set the brand and canonical URL; inspect the sitemap and calculator choices; accept the demonstration disclosures. Save each step. Wizard position persists.
3. Generate content. Jobs are persistent and processed by the worker. Open **Content** to edit titles, metadata and plain text. Save, then build. Regeneration preserves edited pages; explicit replacement checkboxes appear in the generation step.
4. **Quality checks:** inspect findings and the authenticated preview. Fix critical issues. Review keyboard use, small screens, printed results, legal frameworks and source statuses. Acknowledge manual review and approve the exact artifact.
5. Download its ZIP, extract it, and serve the extracted directory with any static HTTP server. It contains HTML, CSS, a local calculator bundle, `robots.txt`, sitemap, disclosures and complete configuration metadata. No dashboard or API is needed.
6. Simulated deployment records an explicit simulation with zero infrastructure changes. Live publication remains blocked even after local approval. Every project edit invalidates earlier approval; historical builds remain previewable.

Quote intake validates locally and explicitly says nothing was sent. This release intentionally offers no remote submission activation. Fixture exports retain `noindex, nofollow`; `robots.txt` also disallows crawling. These are indexing instructions, not access controls. Exported files are public to anyone you give them to.

See [architecture](docs/architecture.md), [providers and authentication](docs/providers.md), [verification](docs/verification.md), and [implementation checklist / roadmap](docs/roadmap.md).

Production preparation and the remaining launch work are tracked in [production launch](docs/production-launch.md). The Content area now supports persistent daily or weekly **draft refresh** schedules; these preserve edited pages and do not authorize publication. The worker must be running. Real scheduled article creation and publishing still need live providers and a publication pipeline.

Production sign-in now uses email/password with server-managed HttpOnly cookies, automatic refresh and logout. Operator accounts require administrator-provisioned organization membership. See [operator sign-in](docs/authentication.md). Render deployments must be **Web Services**; Private Services do not have browser-accessible URLs. On Render, the assigned public URL is used when `APP_ORIGIN` is unset or still an `.invalid` placeholder. Use `pnpm test:auth` for the dedicated authentication browser checks.
