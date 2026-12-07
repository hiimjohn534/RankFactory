import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { defaultSite, generatePages } from "../packages/research/index.ts";
import { calculate, calculators } from "../packages/calculators/index.ts";
import { pageHtml } from "../packages/exporter/index.ts";
import { SQLiteRepository } from "../packages/repository/index.ts";
import { enqueue, runNext } from "../packages/workflows/index.ts";

test("epoxy estimator supports scoped rates, zero separate prep, repairs and fractional measurements", () => {
  const calculator = calculators.find((c) => c.id === "epoxy")!;
  const defaults = { length: 20, width: 20, rate: 4, prepRate: 1, repairs: 0 };
  const result = calculate(calculator, defaults);
  assert.equal(result.items[0].value, 400);
  assert.equal(result.items[0].unit, "ft²");
  assert.equal(result.total, 2000);
  assert.equal(calculate(calculator, { ...defaults, prepRate: 0, repairs: 150 }).total, 1750);
  assert.equal(calculate(calculator, { ...defaults, length: 20.5 }).total, 2050);
  assert.throws(() => calculate(calculator, { ...defaults, prepRate: -1 }));
  assert.match(calculator.provenance, /Synthetic/);
});

test("epoxy drafts carry source references, preserve edits and export a relevant quote form", () => {
  const site = defaultSite("myrtlebeachepoxyflooring.com", "epoxy");
  assert.deepEqual(site.calculatorIds, ["epoxy"]);
  assert.equal(site.researchReviewed, false);
  assert.equal(site.disclosuresAccepted, false);
  assert.ok(site.sources.every((s) => s.status !== "verified"));
  site.pages = generatePages(site);
  assert.equal(site.pages.length, 9);
  assert.match(site.pages[0].title, /garage/);
  for (const page of site.pages) {
    assert.doesNotMatch(page.body, /fence|stump/i);
    for (const id of page.sourceIds) assert.ok(site.sources.some((s) => s.id === id));
  }
  const materials = site.pages.find((p) => p.slug === "materials")!;
  materials.body = "My reviewed comparison";
  materials.edited = true;
  assert.equal(generatePages(site).find((p) => p.slug === "materials")!.body, materials.body);
  assert.notEqual(generatePages(site, ["materials"]).find((p) => p.slug === "materials")!.body, materials.body);
  const quote = pageHtml(site, site.pages.find((p) => p.slug === "quote")!);
  assert.match(quote, /Approximate floor area/);
  assert.doesNotMatch(quote, /Proposed length/);
  assert.match(quote, /noindex/);
  site.modules = site.modules.filter((m) => m !== "materials");
  assert.ok(!generatePages(site).some((p) => p.slug === "materials"));
  assert.equal(defaultSite("fence.example").niche, "fence");
});

test("epoxy project persists its niche and workflow requests coating keywords", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "rf-epoxy-"));
  const repo = new SQLiteRepository("pilot-test", path.join(dir, "db.sqlite"));
  try {
    const domain = await repo.addDomain("epoxy.example");
    const project = await repo.createProject(domain.id, "epoxy");
    const job = await enqueue(repo, project.id, "generate");
    await runNext(repo);
    const savedJob = await repo.get("jobs", job.id);
    assert.equal(savedJob.state, "succeeded");
    assert.deepEqual(savedJob.output.keywords, [{ term: "Myrtle Beach, South Carolina garage floor coatings", volume: null, status: "fixture" }]);
    const saved = await repo.get("projects", project.id);
    assert.equal(saved.site.niche, "epoxy");
    assert.match(saved.site.pages[0].body, /garage/);
    assert.equal(saved.site.researchReviewed, false);
    assert.equal((await repo.list("artifacts")).length, 0);
  } finally {
    repo.close();
  }
});
