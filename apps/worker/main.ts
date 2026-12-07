import { SQLiteRepository } from "../../packages/repository/index.ts";
import {
  recoverOrganizations,
  runWorkerTick,
} from "../../packages/workflows/worker.ts";
import { mkdir, open, unlink, readFile } from "node:fs/promises";
import path from "node:path";
import { dataRoot } from "../../packages/repository/index.ts";
import { validateAuthEnvironment } from "../../packages/repository/auth.ts";
validateAuthEnvironment();
await mkdir(dataRoot(), { recursive: true });
const lockPath = path.join(dataRoot(), "worker.lock");
try {
  const previous = Number(await readFile(lockPath, "utf8"));
  try {
    process.kill(previous, 0);
    throw Error("Another worker is active");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ESRCH") throw e;
  }
  await unlink(lockPath);
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
}
const lock = await open(lockPath, "wx");
await lock.writeFile(String(process.pid));
const repo = new SQLiteRepository();
await recoverOrganizations(repo);
let stopped = false;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    stopped = true;
  });
console.log(
  "RankFactory worker ready (concurrency 1 across organizations, persistent draft schedules)",
);
try {
  while (!stopped) {
    await runWorkerTick(repo);
    await new Promise((r) => setTimeout(r, 750));
  }
} finally {
  repo.close();
  await lock.close();
  await unlink(lockPath);
}
