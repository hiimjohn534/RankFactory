# Providers and authentication

The supported release mode is `PROVIDER_MODE=mock`. Any other value fails explicitly; it never falls back. All actual provider costs are recorded as USD 0. Calculator figures are separately labeled illustrative USD amounts, never operating costs. The dashboard Settings describes all five boundaries; adapters are in `packages/providers`.

Before adding a live adapter, implement its interface, explicit configuration validation, failure tests, consent/privacy review, cost accounting and timeouts. AI must return schema-validated structured content with evidence references. Keyword volume is `null` in fixtures, never fabricated. Hosting exposes simulation only. Analytics returns a labeled empty fixture. Notifications return an in-process simulation; they send no messages.

For optional Supabase storage, review and apply `supabase/migrations/20261207074556_rankfactory_local_mvp.sql` to a chosen project. Tables use RLS plus membership checks and composite organization references. Configure Data API grants as required by the project's exposure settings. The migration grants authenticated access under RLS and no membership writes. `SupabaseRepository` accepts a URL, publishable key, verified user access token and organization UUID. Its entity methods are suitable for integration experiments; it does not implement distributed scheduling or remote artifact storage. Do not route the local worker to it without implementing those pieces.

Production dashboard authentication requires `NODE_ENV=production`, `AUTH_MODE=supabase`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY`. Create an organization and membership administratively. The dashboard accepts a Supabase access token through its authentication screen or an Authorization Bearer header. The screen uses a SameSite cookie, secure under HTTPS; tokens must be refreshed manually in this MVP. API and preview resources validate the token with Supabase and look up membership. No service-role key belongs in this application. Production auth requires a deployment security review and integration tests against your own project before use.

The single-container worker discovers all stored organizations and runs scoped queues and persistent draft schedules under one global process lock. SQLite and build artifacts must live on the shared persistent disk. The Supabase adapter does not implement distributed worker orchestration. Development auth cannot start in production, including `next start`; a production build itself requires no credentials because it makes no authenticated requests. See [production launch](production-launch.md) for the deployment package and remaining live integrations.

Official references consulted December 7, 2026:

- [Next route handlers](https://nextjs.org/docs/app/getting-started/route-handlers)
- [Astro programmatic API](https://docs.astro.build/en/reference/programmatic-reference/) and [static output](https://docs.astro.build/en/reference/configuration-reference/)
- [Tailwind Next installation](https://tailwindcss.com/docs/installation/framework-guides/nextjs)
- [shadcn manual installation](https://ui.shadcn.com/docs/installation/manual)
- [Supabase changelog](https://supabase.com/changelog.md), [getUser](https://supabase.com/docs/reference/javascript/auth-getuser) and [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

Dependencies are pinned and a pnpm lockfile is included. These are tested versions, not a claim that every dependency is the newest release. Recheck security advisories and migration notes before production adoption.
