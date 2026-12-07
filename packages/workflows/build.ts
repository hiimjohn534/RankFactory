import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Site, Job } from "../schemas/index.ts";
import type { SQLiteRepository } from "../repository/index.ts";
import type { buildExport } from "../exporter/index.ts";
export async function isolatedBuild(
  site: Site,
  root: string,
  job: Job,
  repo: SQLiteRepository,
): Promise<Awaited<ReturnType<typeof buildExport>>> {
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, "snapshot.json"), JSON.stringify(site));
  return new Promise((resolve, reject) => {
    let logs = "",
      done = false;
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        fileURLToPath(new URL("../../scripts/build-site.ts", import.meta.url)),
        root,
      ],
      {
        windowsHide: true,
        env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    child.stdout.on("data", (b) => {
      logs = (logs + String(b)).slice(-10000);
    });
    child.stderr.on("data", (b) => {
      logs = (logs + String(b)).slice(-10000);
    });
    const fail = (reason: string) => {
      if (done) return;
      done = true;
      clearInterval(poll);
      child.kill();
      reject(Error(reason));
    };
    const poll = setInterval(() => {
      void repo
        .get("jobs", job.id)
        .then((current) => {
          if (current.cancelRequested) fail("CANCELLED");
          else if (Date.now() - job.startedAt! > job.timeoutMs)
            fail("Job timeout");
        })
        .catch((e) => fail(e.message));
    }, 200);
    child.on("error", (e) => fail(e.message));
    child.on("exit", async (code) => {
      if (done) return;
      done = true;
      clearInterval(poll);
      if (code !== 0) {
        reject(Error(`Build failed: ${logs}`));
        return;
      }
      try {
        resolve(
          JSON.parse(await readFile(path.join(root, "result.json"), "utf8")),
        );
      } catch (e) {
        reject(e);
      }
    });
  });
}
