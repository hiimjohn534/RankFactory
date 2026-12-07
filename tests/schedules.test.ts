import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp } from "node:fs/promises";
import path from "node:path";
import { SQLiteRepository } from "../packages/repository/index.ts";
import {
  newSchedule,
  saveSchedule,
  dispatchDueSchedules,
} from "../packages/workflows/schedules.ts";
import {
  runWorkerTick,
  recoverOrganizations,
} from "../packages/workflows/worker.ts";

test("schedules persist, coalesce missed runs, isolate organizations, and queue drafts exactly once", async () => {
  await mkdir("data", { recursive: true });
  const root = await mkdtemp(path.join(process.cwd(), "data", "schedules-")),
    filename = path.join(root, "db.sqlite");
  const repo = new SQLiteRepository("production-org-a", filename),
    other = new SQLiteRepository("production-org-b", filename);
  try {
    const d = await repo.addDomain("a.example"),
      p = await repo.createProject(d.id);
    const now = Date.now(),
      schedule = newSchedule(p.id, now);
    schedule.nextRunAt = now - 7 * 86400000;
    await saveSchedule(repo, schedule);
    await assert.rejects(() => saveSchedule(other, schedule), /not found/);
    assert.equal((await other.list("schedules")).length, 0);
    assert.equal(await dispatchDueSchedules(repo, now), 1);
    assert.equal(await dispatchDueSchedules(repo, now), 0);
    const job = (await repo.list("jobs"))[0];
    assert.equal(job.type, "generate");
    assert.match(job.logs.join(" "), /No build approval or publication/);
    assert.equal(
      (await repo.list("schedules"))[0].nextRunAt,
      now + 168 * 3600000,
    );
    // Simulate a missed occurrence while the earlier job is still queued.
    const due = await repo.get("schedules", schedule.id);
    due.nextRunAt = now;
    await saveSchedule(repo, due);
    assert.equal(await dispatchDueSchedules(repo, now), 0);
    assert.equal((await repo.list("jobs")).length, 1);
    const bDomain = await other.addDomain("b.example"),
      b = await other.createProject(bDomain.id);
    const bSchedule = newSchedule(b.id, now);
    bSchedule.nextRunAt = now - 1;
    await saveSchedule(other, bSchedule);
    await recoverOrganizations(repo);
    await runWorkerTick(repo);
    assert.equal((await repo.get("jobs", job.id)).state, "succeeded");
    assert.equal((await other.list("jobs"))[0].state, "succeeded");
    assert.equal((await repo.get("projects", p.id)).site.pages.length, 9);
    assert.equal((await other.get("projects", b.id)).site.pages.length, 9);
    const paused = await repo.get("schedules", schedule.id);
    paused.enabled = false;
    paused.nextRunAt = now - 1;
    await saveSchedule(repo, paused);
    assert.equal(await dispatchDueSchedules(repo, now), 0);
    const reopened = new SQLiteRepository(repo.org, filename);
    assert.equal((await reopened.get("schedules", schedule.id)).enabled, false);
    reopened.close();
    await assert.rejects(() =>
      saveSchedule(repo, { ...paused, reviewMode: "publish" }),
    );
    await assert.rejects(
      () => saveSchedule(repo, { ...paused, id: crypto.randomUUID() }),
      /already exists/,
    );
  } finally {
    repo.close();
    other.close();
  }
});
