# Architecture

`apps/dashboard` is a Next.js App Router dashboard with Tailwind and an editable shadcn/ui Button in `packages/ui`. `apps/worker` runs one local job at a time, enforced by an exclusive PID lock. Webpack is explicit to avoid Windows Turbopack junction issues. Astro builds separate source trees for each immutable snapshot; no generated JavaScript or user expressions are evaluated.

Shared packages:

| Package     | Responsibility                                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| schemas     | Version 1 Zod contracts for sites, content, claims, sources, jobs, manifests, findings and artifacts                     |
| repository  | Organization-scoped async repository contract; SQLite implementation and optional Supabase adapter; authentication guard |
| modules     | Twelve manifests with transitive dependencies, rendering keys, inputs, disclosures, checks and maintenance               |
| research    | Deterministic fixture evidence, assumptions and content templates                                                        |
| calculators | Validated expression trees and shared server/browser interpreter                                                         |
| providers   | Explicit mock AI, keywords, hosting, analytics and notifications                                                         |
| workflows   | Queue, lifecycle, logs, retries, recovery, cancellation, timeout and approval                                            |
| exporter    | Escaped HTML, isolated Astro static build, browser bundle, asset hash and ZIP                                            |
| validation  | Automated artifact checks and separate manual/publication findings                                                       |

SQLite uses WAL, busy timeouts, composite organization/entity keys, unique organization/domain and idempotency indexes, transactional project revisions and version history. Content lives in validated JSON snapshots locally. Supabase has entity tables, composite organization foreign keys, normalized source/claim/page relationships, version snapshots and RLS. The optional remote adapter is a library, not a switch for the local worker; remote queue claiming and artifact storage are future work.

Workflow transitions are `queued → running → succeeded | failed | cancelled`; explicit retries use `failed → queued`, capped at three attempts. Phases cover research, generation, immutable snapshot, Astro build, validation, build review and simulated deployment. Inputs, output, logs, attempts, start/update times, timeout, actual USD cost and idempotency keys persist. A worker restart recovers interrupted jobs and rebuilds incomplete artifacts. AI content generation uses a revision check, so concurrent edits are never silently overwritten.

Astro builds run in a child process. The supervisor polls cancellation and elapsed timeout, terminates the child, and records terminal state. Successful builds are added only after validation. Approvals bind the artifact revision and SHA-256 over all exported files, sorted by path. Edits revoke approvals transactionally. Downloads recheck current revision and file integrity, then recreate ZIP bytes from the checked files. Local filesystem access is trusted; do not expose the writable data directory to untrusted users.

Previews authorize every resource request, use a scoped artifact lookup, validate resource paths, send no-store and noindex headers, and apply a restrictive CSP preventing network connections and form transmission. Development identity is restricted to localhost; development binds 127.0.0.1. Production startup fails if development auth is active. Supabase identity is verified with `getUser`; membership is queried under the user's token. A membership record must be provisioned administratively.

All page body content is plain text escaped before rendering. Canonicals and source URLs are validated URLs; brand color uses a strict hex schema. Calculators use allowlisted number/input, arithmetic, comparisons and conditionals with a depth limit. Bounds, finite results, units, provenance and fixture labels are shared with the browser bundle. No `eval`, `Function`, generated code or remote services are required by an export.
