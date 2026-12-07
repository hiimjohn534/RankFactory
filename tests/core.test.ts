import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  calculators,
  calculate,
  evaluate,
  expressionSchema,
} from "../packages/calculators/index.ts";
import {
  siteSchema,
  domainSchema,
  artifactSchema,
  jobSchema,
  claimSchema,
} from "../packages/schemas/index.ts";
import { resolveModules, registry } from "../packages/modules/index.ts";
import { defaultSite, generatePages } from "../packages/research/index.ts";
import { SQLiteRepository } from "../packages/repository/index.ts";
import { validateAuthEnvironment } from "../packages/repository/auth.ts";
import {
  enqueue,
  runNext,
  cancel,
  retry,
  recover,
  approve,
  approvedArtifact,
  transition,
} from "../packages/workflows/index.ts";
import { providers } from "../packages/providers/index.ts";
import { unzipSync, strFromU8 } from "fflate";
import { validateSite } from "../packages/validation/index.ts";
test("schemas enforce hostname, configuration, sources and versions", () => {
  assert.equal(domainSchema.parse("EXAMPLE.COM"), "example.com");
  for (const bad of ["https://example.com", "-bad.com", "a..com", "a.com/path"])
    assert.throws(() => domainSchema.parse(bad));
  assert.throws(() =>
    siteSchema.parse({ ...defaultSite("a.example"), color: "red;url(x)" }),
  );
  assert.throws(() =>
    claimSchema.parse({
      version: 1,
      id: "x",
      text: "x",
      sourceIds: [],
      status: "verified",
      assumptions: [],
    }),
  );
  assert.throws(() =>
    siteSchema.parse({ ...defaultSite("a.example"), version: 2 }),
  );
});
test("module registry validates and resolves transitive dependencies", () => {
  assert.equal(registry.length, 12);
  assert.deepEqual(resolveModules(["quote"]), [
    "branding",
    "navigation",
    "privacy",
    "disclosure",
    "quote",
  ]);
  assert.throws(() => resolveModules(["unknown"]));
});
test("calculator values, units, boundaries, allowlist and conditionals", () => {
  const [fence, concrete, stump] = calculators;
  assert.equal(
    calculate(fence, { length: 150, rate: 22, gates: 1 }).total,
    5350,
  );
  assert.ok(
    Math.abs(
      calculate(concrete, { length: 10, width: 10, depth: 4, rate: 160 })
        .total - 197.530864,
    ) < 0.001,
  );
  assert.equal(calculate(stump, { diameter: 24, count: 2 }).total, 240);
  for (const c of calculators) {
    const defaults = Object.fromEntries(
      c.inputs.map((i) => [i.name, i.default]),
    );
    for (const input of c.inputs) {
      calculate(c, { ...defaults, [input.name]: input.min });
      calculate(c, { ...defaults, [input.name]: input.max });
      assert.throws(() =>
        calculate(c, { ...defaults, [input.name]: input.max + 1 }),
      );
      assert.throws(() => calculate(c, { ...defaults, [input.name]: NaN }));
    }
  }
  assert.throws(() =>
    expressionSchema.parse({ op: "eval", value: "process.exit()" }),
  );
  assert.throws(() =>
    evaluate(
      {
        op: "div",
        args: [
          { op: "number", value: 1 },
          { op: "number", value: 0 },
        ],
      },
      {},
    ),
  );
  assert.equal(
    evaluate(
      {
        op: "if",
        args: [
          {
            op: "lt",
            args: [
              { op: "number", value: 1 },
              { op: "number", value: 2 },
            ],
          },
          { op: "number", value: 7 },
          { op: "number", value: 9 },
        ],
      },
      {},
    ),
    7,
  );
});
test("regeneration preserves manual edits unless selected", () => {
  const site = defaultSite("a.example");
  site.pages = generatePages(site);
  site.pages[0].body = "My edited introduction";
  site.pages[0].edited = true;
  assert.equal(generatePages(site)[0].body, "My edited introduction");
  assert.notEqual(generatePages(site, [""])[0].body, "My edited introduction");
});
test("provider boundaries and production auth fail closed", () => {
  assert.throws(() => providers("live"));
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    AUTH_MODE: process.env.AUTH_MODE,
  };
  process.env.NODE_ENV = "production";
  process.env.AUTH_MODE = "development";
  assert.throws(validateAuthEnvironment, /Production startup blocked/);
  for (const [k, v] of Object.entries(previous)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});
test("repository isolation, imports, revisions, restart recovery and workflow failures", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "rf-test-")),
    file = path.join(dir, "db.sqlite");
  const repo = new SQLiteRepository("one", file),
    other = new SQLiteRepository("two", file);
  try {
    const rows = await repo.importDomains(
      "domain\nvalid.example\ninvalid/path\nvalid.example\nsecond.example,extra\n",
    );
    assert.deepEqual(
      rows.map((r) => r.status),
      ["created", "error", "error", "error"],
    );
    await assert.rejects(() => repo.importDomains("hostname\na.example"));
    await assert.rejects(() => repo.importDomains('domain\n"unterminated'));
    const d = (await repo.list("domains"))[0];
    assert.equal((await other.list("domains")).length, 0);
    await assert.rejects(() => other.get("domains", d.id));
    const p = await repo.createProject(d.id);
    p.site.name = "Version 2";
    await repo.saveProject(p, 1);
    assert.equal((await repo.history(p.id)).length, 2);
    await assert.rejects(() => repo.saveProject(p, 1), /changed/);
    const j = await enqueue(repo, p.id, "generate", {}, "same");
    assert.equal((await enqueue(repo, p.id, "generate", {}, "same")).id, j.id);
    await cancel(repo, j.id);
    assert.equal((await repo.get("jobs", j.id)).state, "cancelled");
    assert.throws(() => transition(j, "succeeded"));
    const interrupted = await enqueue(repo, p.id, "generate");
    interrupted.state = "running";
    interrupted.attempt = 1;
    await repo.put("jobs", interrupted);
    await recover(repo);
    assert.equal((await repo.get("jobs", interrupted.id)).state, "queued");
    process.env.MOCK_PROVIDER_FAIL = "1";
    await runNext(repo);
    delete process.env.MOCK_PROVIDER_FAIL;
    assert.equal((await repo.get("jobs", interrupted.id)).state, "failed");
    await retry(repo, interrupted.id);
    await runNext(repo);
    assert.equal((await repo.get("jobs", interrupted.id)).state, "succeeded");
    jobSchema.parse(await repo.get("jobs", interrupted.id));
    const timed = await enqueue(repo, p.id, "generate");
    timed.timeoutMs = -1;
    await repo.put("jobs", timed);
    await runNext(repo);
    assert.match((await repo.get("jobs", timed.id)).logs.join(" "), /timeout/);
    repo.close();
    const reopened = new SQLiteRepository("one", file);
    assert.equal((await reopened.get("projects", p.id)).site.name, "Version 2");
    reopened.close();
  } finally {
    delete process.env.MOCK_PROVIDER_FAIL;
    other.close();
    try {
      repo.close();
    } catch {}
  }
});
test("Astro artifact, QA, ZIP, approval binding, stale approvals and failed builds", async () => {
  const dir = await mkdtemp(
    path.join(
      await mkdir(path.join(process.cwd(), "data"), { recursive: true }).then(
        () => path.join(process.cwd(), "data"),
      ),
      "rf-build-",
    ),
  );
  const previous = process.env.RANKFACTORY_DATA;
  process.env.RANKFACTORY_DATA = dir;
  const repo = new SQLiteRepository("one", path.join(dir, "db.sqlite"));
  try {
    const domain = await repo.addDomain("fence.example");
    const p = await repo.createProject(domain.id);
    await enqueue(repo, p.id, "build");
    await runNext(repo);
    const failed = (await repo.list("jobs"))[0];
    assert.equal(failed.state, "failed");
    p.site.pages = generatePages(p.site);
    p.site.researchReviewed = true;
    p.site.disclosuresAccepted = true;
    await repo.saveProject(p, 1);
    await enqueue(repo, p.id, "build");
    await runNext(repo);
    const artifacts = await repo.list("artifacts");
    assert.equal(artifacts.length, 1, JSON.stringify(await repo.list("jobs")));
    const a = artifactSchema.parse(artifacts[0]);
    assert.equal(
      a.findings.filter((f) => f.severity === "critical").length,
      0,
      JSON.stringify(a.findings),
    );
    assert.ok(a.findings.some((f) => f.scope === "publication"));
    const zip = unzipSync(await readFile(a.zipPath));
    for (const file of [
      "index.html",
      "calculator.js",
      "style.css",
      "config.json",
      "sitemap.xml",
      "robots.txt",
      "privacy/index.html",
      "disclosure/index.html",
      "quote/index.html",
    ])
      assert.ok(zip[file], file);
    const files = Object.fromEntries(
      Object.entries(zip).map(([k, v]) => [k, strFromU8(v)]),
    );
    assert.match(
      files["pricing/index.html"],
      /fixture-pricing|synthetic|Fixture/,
    );
    assert.match(files["directory/index.html"], /No verified contractors/);
    assert.match(files["quote/index.html"], /Nothing|nothing/);
    assert.match(files["index.html"], /noindex/);
    assert.ok(
      validateSite({ ...p.site, researchReviewed: false }, files).some(
        (f) => f.severity === "critical",
      ),
    );
    const broken = {
      ...files,
      "index.html": files["index.html"].replace(
        'href="./pricing/"',
        'href="./missing/"',
      ),
    };
    assert.ok(validateSite(p.site, broken).some((f) => f.code === "link"));
    assert.ok(
      validateSite({ ...p.site, sources: [], claims: [] }, files).some(
        (f) => f.code === "research-missing",
      ),
    );
    assert.ok(
      validateSite(
        { ...p.site, canonical: "https://wrong.example/path" },
        files,
      ).some((f) => f.code === "canonical-configuration"),
    );
    await assert.rejects(() => approvedArtifact(repo, a.id));
    await approve(repo, a.id);
    await approvedArtifact(repo, a.id);
    await enqueue(repo, p.id, "simulate", { artifactId: a.id });
    await runNext(repo);
    assert.equal((await repo.list("jobs")).at(-1)?.output.changes, 0);
    const current = await repo.get("projects", p.id);
    current.site.name = "Changed";
    await repo.saveProject(current, current.revision);
    await assert.rejects(() => approvedArtifact(repo, a.id));
    await assert.rejects(() => approve(repo, a.id), /Stale/);
    assert.equal((await repo.get("artifacts", a.id)).approvedHash, null);
    await writeFile(path.join(a.directory, "index.html"), "tampered");
  } finally {
    repo.close();
    if (previous === undefined) delete process.env.RANKFACTORY_DATA;
    else process.env.RANKFACTORY_DATA = previous;
  }
});
