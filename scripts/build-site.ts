import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildExport } from "../packages/exporter/index.ts";
const root = path.resolve(process.argv[2]);
try {
  const site = JSON.parse(
    await readFile(path.join(root, "snapshot.json"), "utf8"),
  );
  const result = await buildExport(site, root);
  await writeFile(path.join(root, "result.json"), JSON.stringify(result));
} catch (e) {
  console.error((e as Error).stack);
  process.exitCode = 1;
}
