import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

test("garage coating project generates and exports a working standalone estimator", async ({ page, request }) => {
  const hostname = `epoxy-${Date.now()}.example`;
  await page.goto("/");
  await page.getByRole("button", { name: "Domains", exact: true }).click();
  await page.getByLabel("Domain hostname").fill(hostname);
  await page.getByRole("button", { name: "Add domain", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: hostname });
  await expect(row.getByRole("combobox")).toHaveValue("epoxy");
  // Exercise the selection as well as the hostname suggestion.
  await row.getByRole("combobox").selectOption("fence");
  await row.getByRole("combobox").selectOption("epoxy");
  await row.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Research", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Read source" })).toHaveCount(2);
  const state = await (await request.get("/api/studio")).json();
  const project = state.projects.find((p: { site: { domain: string } }) => p.site.domain === hostname);
  expect(project.site.niche).toBe("epoxy");
  expect(project.site.researchReviewed).toBe(false);
  expect((await request.post("/api/studio", { data: { action: "save", projectId: project.id, revision: project.revision, site: { ...project.site, niche: "fence" } } })).status()).toBe(400);
  expect((await request.post("/api/studio", { data: { action: "project", domainId: project.domainId, niche: "unsupported" } })).status()).toBe(400);
  await page.getByText("I reviewed the evidence statuses and assumptions.").click();
  await page.getByRole("button", { name: "5. Disclosures" }).click();
  await page.getByText("I accept the fixture disclosures and understand live publication is blocked.").click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  const generate = await (await request.post("/api/studio", { data: { action: "generate", projectId: project.id } })).json();
  await expect.poll(async () => {
    const state = await (await request.get("/api/studio")).json();
    return state.jobs.find((j: { id: string }) => j.id === generate.result.id)?.state;
  }, { timeout: 30000 }).toBe("succeeded");
  const build = await (await request.post("/api/studio", { data: { action: "build", projectId: project.id } })).json();
  await expect.poll(async () => {
    const state = await (await request.get("/api/studio")).json();
    return state.jobs.find((j: { id: string }) => j.id === build.result.id)?.state;
  }, { timeout: 60000 }).toBe("succeeded");
  const builtState = await (await request.get("/api/studio")).json();
  const artifact = builtState.artifacts.find((a: { projectId: string }) => a.projectId === project.id);
  expect(artifact.findings.filter((f: { severity: string }) => f.severity === "critical")).toHaveLength(0);
  expect(artifact.findings.some((f: { scope: string }) => f.scope === "publication")).toBe(true);
  expect((await request.get(`/export/${artifact.id}`)).status()).toBe(403);

  // Serve the actual generated files on their own origin, without the dashboard.
  const root = path.resolve(artifact.directory);
  const server = createServer(async (req, res) => {
    try {
      let name = decodeURIComponent(new URL(req.url!, "http://localhost").pathname);
      if (name.endsWith("/")) name += "index.html";
      const file = path.resolve(root, `.${name}`);
      if (!file.startsWith(root + path.sep)) throw Error("Invalid path");
      res.setHeader("Content-Type", name.endsWith(".js") ? "text/javascript" : name.endsWith(".css") ? "text/css" : "text/html");
      res.end(await readFile(file));
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    await page.goto(`${origin}/calculators/`);
    await expect(page.locator("form[data-calculator]")).toHaveCount(1);
    await expect(page.locator("output")).toContainText("2000.00 USD");
    await page.getByLabel("Garage length (ft)").fill("30");
    await page.getByLabel("Illustrative repair allowance (USD)").fill("100");
    await expect(page.locator("output")).toContainText("3100.00 USD");
    await page.getByLabel("Illustrative preparation rate (USD/ft²)").fill("0");
    await expect(page.locator("output")).toContainText("2500.00 USD");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download summary" }).click();
    expect((await download).suggestedFilename()).toBe("epoxy-illustrative-result.txt");
    await page.goto(`${origin}/quote/`);
    await page.getByLabel("Name", { exact: true }).fill("Example Visitor");
    await page.getByLabel("Email", { exact: true }).fill("visitor@example.com");
    await page.getByLabel("Approximate floor area (ft²)").fill("600");
    await page.getByLabel("I understand this demonstration sends nothing").check();
    let submissions = 0;
    page.on("request", (r) => { if (r.method() === "POST") submissions++; });
    await page.getByRole("button", { name: "Validate demo request" }).click();
    await expect(page.locator("#quote-result")).toContainText("Nothing was sent");
    expect(submissions).toBe(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}/`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("garage floor coating");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: "data/epoxy-pilot-mobile.png", fullPage: true });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
