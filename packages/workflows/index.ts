import { randomUUID } from "node:crypto";
import path from "node:path";
import { SQLiteRepository, dataRoot } from "../repository/index.ts";
import {
  type Job,
  type Artifact,
  jobSchema,
  siteSchema,
} from "../schemas/index.ts";
import { providers } from "../providers/index.ts";
import { hashFiles, readTree } from "../exporter/index.ts";
import { isolatedBuild } from "./build.ts";
export const lifecycle = [
  "queued",
  "research",
  "generation",
  "configuration-snapshot",
  "building",
  "validation",
  "build-review",
  "simulated-deployment",
];
export function transition(job: Job, state: Job["state"]) {
  const allowed: Record<Job["state"], Job["state"][]> = {
    queued: ["running", "cancelled"],
    running: ["succeeded", "failed", "cancelled"],
    failed: ["queued"],
    succeeded: [],
    cancelled: [],
  };
  if (!allowed[job.state].includes(state))
    throw Error(`Invalid transition ${job.state} → ${state}`);
  job.state = state;
  job.updatedAt = Date.now();
  return job;
}
export async function enqueue(
  repo: SQLiteRepository,
  projectId: string,
  type: Job["type"],
  input: Record<string, unknown> = {},
  key: string = randomUUID(),
) {
  const project = await repo.get("projects", projectId);
  if (type === "build")
    input = {
      ...input,
      snapshot: structuredClone(project.site),
      revision: project.revision,
    };
  const existing = (await repo.list("jobs")).find(
    (j) => j.idempotencyKey === key,
  );
  if (existing) {
    if (
      existing.projectId !== projectId ||
      existing.type !== type ||
      JSON.stringify(existing.input) !== JSON.stringify(input)
    )
      throw Error("Idempotency key already used for different inputs");
    return existing;
  }
  const job = jobSchema.parse({
    version: 1,
    id: randomUUID(),
    projectId,
    type,
    state: "queued",
    phase: "queued",
    attempt: 0,
    maxAttempts: 3,
    cancelRequested: false,
    timeoutMs: 120000,
    idempotencyKey: key,
    input,
    output: {},
    logs: ["Queued"],
    cost: { amount: 0, currency: "USD", kind: "actual" },
    startedAt: null,
    updatedAt: Date.now(),
  });
  await repo.put("jobs", job);
  return job;
}
export async function cancel(repo: SQLiteRepository, id: string) {
  const job = await repo.get("jobs", id);
  if (job.state === "queued") {
    transition(job, "cancelled");
  } else if (job.state === "running") job.cancelRequested = true;
  else throw Error("Job is already terminal");
  await repo.put("jobs", job);
  return job;
}
export async function retry(repo: SQLiteRepository, id: string) {
  const job = await repo.get("jobs", id);
  if (job.attempt >= job.maxAttempts) throw Error("Retry limit reached");
  transition(job, "queued");
  job.cancelRequested = false;
  job.logs.push("Explicit retry requested");
  await repo.put("jobs", job);
  return job;
}
export async function recover(repo: SQLiteRepository) {
  for (const job of await repo.list("jobs"))
    if (job.state === "running") {
      job.state = job.cancelRequested
        ? "cancelled"
        : job.attempt >= job.maxAttempts
          ? "failed"
          : "queued";
      job.logs.push(
        "Interrupted worker recovered; incomplete work will be rebuilt from snapshot",
      );
      job.startedAt = null;
      await repo.put("jobs", job);
    }
}
export async function approve(repo: SQLiteRepository, id: string) {
  const artifact = await repo.get("artifacts", id),
    project = await repo.get("projects", artifact.projectId);
  if (artifact.revision !== project.revision)
    throw Error("Stale artifact; rebuild after edits");
  if (artifact.findings.some((f) => f.severity === "critical"))
    throw Error("Critical QA failures block approval");
  if (hashFiles(await readTree(artifact.directory)) !== artifact.hash)
    throw Error("Artifact integrity check failed");
  artifact.approvedHash = artifact.hash;
  await repo.put("artifacts", artifact);
  return artifact;
}
export async function approvedArtifact(repo: SQLiteRepository, id: string) {
  const artifact = await repo.get("artifacts", id),
    project = await repo.get("projects", artifact.projectId);
  if (
    artifact.approvedHash !== artifact.hash ||
    artifact.revision !== project.revision
  )
    throw Error("Current artifact approval required");
  if (hashFiles(await readTree(artifact.directory)) !== artifact.hash)
    throw Error("Artifact integrity check failed");
  return artifact;
}
export async function runNext(repo: SQLiteRepository) {
  const jobs = await repo.list("jobs");
  if (jobs.some((j) => j.state === "running")) return false;
  const job = jobs.find((j) => j.state === "queued");
  if (!job) return false;
  const p = await repo.get("projects", job.projectId);
  transition(job, "running");
  job.attempt++;
  job.startedAt = Date.now();
  await repo.put("jobs", job);
  const checkpoint = async (phase: string) => {
    const current = await repo.get("jobs", job.id);
    if (current.cancelRequested) throw Error("CANCELLED");
    if (Date.now() - job.startedAt! > job.timeoutMs) throw Error("Job timeout");
    job.phase = phase;
    job.logs.push(`${new Date().toISOString()} ${phase}`);
    await repo.put("jobs", job);
  };
  try {
    const provider = providers();
    if (job.type === "generate") {
      await checkpoint("research");
      const keywords = await provider.keywords.research(
        `${p.site.location} ${p.site.niche === "epoxy" ? "garage floor coatings" : "fence"}`,
      );
      await checkpoint("generation");
      const replace = Array.isArray(job.input.replaceEdited)
        ? job.input.replaceEdited.filter(
            (s): s is string => typeof s === "string",
          )
        : [];
      p.site.pages = await provider.ai.generate(p.site, replace);
      p.site.wizardStep = 5;
      await checkpoint("saving");
      await repo.saveProject(p, p.revision);
      job.output = { revision: p.revision, keywords };
      job.phase = "content-review";
    } else if (job.type === "build") {
      await checkpoint("configuration-snapshot");
      const id = randomUUID();
      const snapshot = siteSchema.parse(job.input.snapshot ?? p.site);
      const snapshotRevision =
        typeof job.input.revision === "number"
          ? job.input.revision
          : p.revision;
      await checkpoint("building");
      const result = await isolatedBuild(
        snapshot,
        path.join(dataRoot(), "builds", id),
        job,
        repo,
      );
      await checkpoint("validation");
      const artifact: Artifact = {
        version: 1,
        id,
        projectId: p.id,
        revision: snapshotRevision,
        snapshot,
        createdAt: new Date().toISOString(),
        approvedHash: null,
        ...result,
      };
      await repo.put("artifacts", artifact);
      job.output = { artifactId: id, hash: result.hash };
      job.phase = "build-review";
    } else {
      await checkpoint("simulated-deployment");
      const artifact = await approvedArtifact(
        repo,
        String(job.input.artifactId),
      );
      job.output = await provider.hosting.simulate(artifact.hash);
      job.logs.push(
        "Live publication BLOCKED. No DNS, hosting or infrastructure changed.",
      );
    }
    await checkpoint(job.phase);
    transition(job, "succeeded");
  } catch (e) {
    const message = (e as Error).message;
    transition(job, message === "CANCELLED" ? "cancelled" : "failed");
    job.logs.push(message);
    job.output = { error: message };
  }
  await repo.put("jobs", job);
  return true;
}
