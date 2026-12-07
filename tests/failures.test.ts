import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { SQLiteRepository } from "../packages/repository/index.ts";
import { authorize } from "../packages/repository/auth.ts";
import {
  enqueue,
  runNext,
  cancel,
  recover,
  approve,
  approvedArtifact,
} from "../packages/workflows/index.ts";
import { generatePages } from "../packages/research/index.ts";
import { sourceSchema } from "../packages/schemas/index.ts";
import {spawnSync} from 'node:child_process';
test('production CLI exits before serving with development identity',()=>{
  const result=spawnSync(process.execPath,['apps/dashboard/node_modules/next/dist/bin/next','start','apps/dashboard','--hostname','127.0.0.1','--port','3102'],{env:{...process.env,NODE_ENV:'production',AUTH_MODE:'development',NEXT_TELEMETRY_DISABLED:'1'},encoding:'utf8',timeout:10000,windowsHide:true});
  assert.equal(result.status,1,result.stdout+result.stderr);
  assert.match(result.stderr,/Production startup blocked: AUTH_MODE=supabase is required/);
});
test("development auth rejects foreign host headers and source URLs reject active schemes", async () => {
  assert.equal(
    (await authorize(new Request("http://localhost/"))).org,
    "development-org",
  );
  await assert.rejects(() =>
    authorize(
      new Request("http://localhost/", { headers: { host: "evil.example" } }),
    ),
  );
  assert.throws(() =>
    sourceSchema.parse({
      version: 1,
      id: "x",
      title: "X",
      url: "javascript:alert(1)",
      status: "unverified",
      note: "",
    }),
  );
});
test("running builds can be cancelled or timed out; snapshots survive queued edits; tampering blocks approval", async () => {
  await mkdir("data", { recursive: true });
  const root = await mkdtemp(path.join(process.cwd(), "data", "rf-failures-"));
  const previous = process.env.RANKFACTORY_DATA;
  process.env.RANKFACTORY_DATA = root;
  const repo = new SQLiteRepository("one", path.join(root, "db.sqlite"));
  try {
    const d = await repo.addDomain("failures.example");
    const p = await repo.createProject(d.id);
    p.site.pages = generatePages(p.site);
    p.site.researchReviewed = true;
    p.site.disclosuresAccepted = true;
    await repo.saveProject(p, 1);
    const timed = await enqueue(repo, p.id, "build");
    timed.timeoutMs = 250;
    await repo.put("jobs", timed);
    await runNext(repo);
    assert.equal((await repo.get("jobs", timed.id)).state, "failed");
    assert.match((await repo.get("jobs", timed.id)).logs.join(" "), /timeout/);
    const cancelled = await enqueue(repo, p.id, "build");
    const running = runNext(repo);
    const cancelTimer = setTimeout(() => {
      void cancel(repo, cancelled.id);
    }, 400);
    await running;
    clearTimeout(cancelTimer);
    assert.equal((await repo.get("jobs", cancelled.id)).state, "cancelled");
    assert.equal((await repo.list("artifacts")).length, 0);
    const exhausted = await enqueue(repo, p.id, "generate");
    exhausted.state = "running";
    exhausted.attempt = 3;
    await repo.put("jobs", exhausted);
    await recover(repo);
    assert.equal((await repo.get("jobs", exhausted.id)).state, "failed");
    await enqueue(repo, p.id, "build");
    const before = p.site.name;
    p.site.name = "Edited while queued";
    await repo.saveProject(p, p.revision);
    await runNext(repo);
    const artifact = (await repo.list("artifacts")).at(-1)!;
    assert.ok(artifact, JSON.stringify(await repo.list("jobs")));
    assert.equal(artifact.snapshot.name, before);
    assert.equal(artifact.revision, 2);
    await assert.rejects(() => approve(repo, artifact.id), /Stale/);
    const current = await repo.get("projects", p.id);
    await enqueue(repo, p.id, "build");
    await runNext(repo);
    const fresh = (await repo.list("artifacts")).at(-1)!;
    assert.equal(fresh.revision, current.revision);
    await approve(repo, fresh.id);
    await writeFile(path.join(fresh.directory, "index.html"), "tampered");
    await assert.rejects(() => approvedArtifact(repo, fresh.id), /integrity/);
  } finally {
    repo.close();
    if (previous === undefined) delete process.env.RANKFACTORY_DATA;
    else process.env.RANKFACTORY_DATA = previous;
  }
});
