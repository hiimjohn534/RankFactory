import { withSessionHeaders } from "../../../../../packages/repository/session.ts";
import { requestOrigin } from "../../../../../packages/repository/origin.ts";
import { SQLiteRepository } from "../../../../../packages/repository/index.ts";
import { authorize } from "../../../../../packages/repository/auth.ts";
import { siteSchema } from "../../../../../packages/schemas/index.ts";
import {
  registry,
  resolveModules,
} from "../../../../../packages/modules/index.ts";
import { calculators } from "../../../../../packages/calculators/index.ts";
import { saveSchedule } from "../../../../../packages/workflows/schedules.ts";
import {
  enqueue,
  cancel,
  retry,
  approve,
} from "../../../../../packages/workflows/index.ts";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function readStudio(request: Request, sessionHeaders: Headers) {
  let repo: SQLiteRepository | undefined;
  try {
    const identity = await authorize(request, sessionHeaders);
    repo = new SQLiteRepository(identity.org);
    const [domains, projects, jobs, artifacts, schedules] = await Promise.all([
      repo.list("domains"),
      repo.list("projects"),
      repo.list("jobs"),
      repo.list("artifacts"),
      repo.list("schedules"),
    ]);
    return Response.json(
      {
        identity,
        domains,
        projects,
        jobs,
        artifacts,
        schedules,
        registry,
        calculators,
        settings: {
          authMode: process.env.AUTH_MODE ?? "development",
          providerMode: process.env.PROVIDER_MODE ?? "mock",
          storage: "SQLite",
          livePublication: false,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 401 });
  } finally {
    repo?.close();
  }
}
async function mutateStudio(request: Request, sessionHeaders: Headers) {
  let repo: SQLiteRepository | undefined;
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== requestOrigin(request))
      throw Error("Cross-origin mutation blocked");
    const identity = await authorize(request, sessionHeaders);
    repo = new SQLiteRepository(identity.org);
    const raw = await request.text();
    if (raw.length > 1_100_000) throw Error("Request too large");
    const data = JSON.parse(raw);
    let result: unknown;
    switch (data.action) {
      case "domain":
        result = await repo.addDomain(data.hostname);
        break;
      case "import":
        result = await repo.importDomains(data.csv);
        break;
      case "project":
        result = await repo.createProject(data.domainId, data.niche);
        break;
      case "save": {
        const p = await repo.get("projects", data.projectId);
        const site = siteSchema.parse(data.site);
        if (site.domain !== p.site.domain)
          throw Error("Project domain cannot be changed");
        if (site.niche !== p.site.niche)
          throw Error("Create a new project to change its niche and research template");
        site.modules = resolveModules(site.modules);
        result = await repo.saveProject({ ...p, site }, data.revision);
        break;
      }
      case "history":
        result = await repo.history(data.projectId);
        break;
      case "schedule":
        result = await saveSchedule(repo, data.schedule);
        break;
      case "generate":
      case "build":
      case "simulate":
        result = await enqueue(
          repo,
          data.projectId,
          data.action,
          data.input ?? {},
          data.key,
        );
        break;
      case "cancel":
        result = await cancel(repo, data.id);
        break;
      case "retry":
        result = await retry(repo, data.id);
        break;
      case "approve":
        if (data.manualReviewed !== true)
          throw Error("Manual review acknowledgement required");
        result = await approve(repo, data.id);
        break;
      default:
        throw Error("Unknown action");
    }
    return Response.json({ result });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  } finally {
    repo?.close();
  }
}

export async function GET(request: Request) {
  return withSessionHeaders((h) => readStudio(request, h));
}
export async function POST(request: Request) {
  return withSessionHeaders((h) => mutateStudio(request, h));
}
