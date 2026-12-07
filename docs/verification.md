# Verification record

Verified December 7, 2026 on Windows with Node 25.8.0 and pnpm 12.5.1. Test-created projects and artifacts are disposable and excluded from Git under `data/`.

| Check | Actual result |
| --- | --- |
| `pnpm install` | Passed; pinned transitive versions satisfy release-age policy; only esbuild and sharp build scripts approved |
| `pnpm typecheck` | Passed for shared packages, worker, scripts and Next dashboard |
| `pnpm test` | Passed: 12 tests covering core, failure cases, persistent schedules, organization worker processing and embedded Postgres/RLS |
| `pnpm test:browser --reporter=line` | Passed: 3 Chromium tests, including independently served ZIP and schedule enable/run/pause; latest run 26.8 seconds |
| `pnpm build` | Passed: webpack production compile, TypeScript, prerender and build traces |
| Production CLI with `AUTH_MODE=development` | Rejected with exit 1 before serving; regression covered in failure tests |
| `pnpm example` | Generated the nine-page Myrtle Beach fixture and a complete ZIP with zero critical automated QA findings; manual approval remains pending |
| Production Docker image | Built successfully on Linux/Node 22, including Next production build |
| Container runtime smoke | Dashboard HTTP 200, unauthenticated API HTTP 401, writable SQLite named volume, restart succeeded; placeholder auth settings, no live tenant calls |

Local logs: `data/production-build.log`, `data/browser-verification.log`, `data/production-auth-guard.log`. The example artifact is under `data/builds/`; IDs and SHA-256 are visible in the dashboard. Mobile export inspection is captured in `data/standalone-mobile.png`.

Production preparation logs: `data/container-build.log`, `data/production-prep-browser.log`. Docker is a local deployment package; no cloud services or DNS were changed. The auth tenant, real providers and publication pipeline remain unverified/unimplemented as detailed in [production launch](production-launch.md).

Environment issues resolved during verification: restricted npm DNS needed installation outside the sandbox; pnpm release-age checks required older transitive pins; Windows Turbopack junction failure required webpack; a stale webpack cache after reinstall required a clean generated `.next` directory. Production startup initially rejected auth in instrumentation but kept the process alive; configuration loading now exits immediately, and the real CLI smoke test verifies this behavior.

Coverage includes schema rejection, module dependencies, three calculator formulas and bounds, expression allowlist and conditionals, protected edits, explicit live-provider rejection, production auth refusal, SQLite persistence/isolation/history/imports, idempotency, failed providers, retries, cancellation, timeout, interrupted job recovery, Astro output and ZIP resources, broken links, source/disclosure QA, exact-artifact approval, stale approval and simulation.

The Playwright test traverses domain creation, research/disclosure review, generation, content editing, QA, protected preview, approval and download. It extracts and independently serves that ZIP, checks calculation changes, summary download, print invocation, narrow viewport overflow, navigation and quote validation with zero POST requests.

Automated accessibility checks cover document landmarks, language, H1 and input labels. Human testing of assistive technologies, full accessibility conformance, real printer output, factual accuracy and legal sufficiency is still required. The print test checks the print action and shipped print stylesheet, not physical printer output. No live providers, remote auth tenant, paid API, DNS or deployed infrastructure are tested or invoked.
