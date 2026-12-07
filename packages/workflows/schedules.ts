import { randomUUID } from "node:crypto";
import { scheduleSchema, type Schedule } from "../schemas/index.ts";
import { SQLiteRepository } from "../repository/index.ts";
import { enqueue } from "./index.ts";

export async function saveSchedule(repo: SQLiteRepository, input: unknown) {
  const parsed = scheduleSchema.parse(input);
  await repo.get("projects", parsed.projectId);
  const existing = (await repo.list("schedules")).find(
    (s) => s.projectId === parsed.projectId,
  );
  if (existing && existing.id !== parsed.id)
    throw Error("A schedule already exists for this project");
  if (
    !existing &&
    (await repo.list("schedules")).some((s) => s.id === parsed.id)
  )
    throw Error("Schedule belongs to another project");
  const schedule = {
    ...parsed,
    lastEnqueuedAt: existing?.lastEnqueuedAt ?? null,
  };
  await repo.put("schedules", schedule);
  return schedule;
}

export function newSchedule(projectId: string, now = Date.now()): Schedule {
  return {
    version: 1,
    id: randomUUID(),
    projectId,
    enabled: true,
    intervalHours: 168,
    nextRunAt: now + 168 * 3600000,
    lastEnqueuedAt: null,
    reviewMode: "draft",
  };
}

// Runs inside the one worker. An atomic transaction commits both the job and
// schedule advancement, so a restart never duplicates an occurrence.
export async function dispatchDueSchedules(
  repo: SQLiteRepository,
  now = Date.now(),
) {
  repo.db.exec("BEGIN IMMEDIATE");
  try {
    let count = 0;
    for (const raw of await repo.list("schedules")) {
      const schedule = scheduleSchema.parse(raw);
      if (!schedule.enabled || schedule.nextRunAt > now) continue;
      const jobs = await repo.list("jobs");
      const busy = jobs.some(
        (j) =>
          j.projectId === schedule.projectId &&
          ["queued", "running"].includes(j.state),
      );
      if (!busy) {
        const job = await enqueue(
          repo,
          schedule.projectId,
          "generate",
          { scheduleId: schedule.id, dueAt: schedule.nextRunAt },
          `schedule:${schedule.id}:${schedule.nextRunAt}`,
        );
        job.logs.push(
          "Scheduled draft refresh. Manual edits preserved. No build approval or publication authorized.",
        );
        await repo.put("jobs", job);
        schedule.lastEnqueuedAt = now;
        count++;
      }
      // Coalesce missed occurrences and skip a busy project; no catch-up storm.
      schedule.nextRunAt = now + schedule.intervalHours * 3600000;
      await repo.put("schedules", schedule);
    }
    repo.db.exec("COMMIT");
    return count;
  } catch (e) {
    repo.db.exec("ROLLBACK");
    throw e;
  }
}
