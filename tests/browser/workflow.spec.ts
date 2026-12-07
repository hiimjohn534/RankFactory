import { test, expect } from "@playwright/test";
import { unzipSync } from "fflate";
import { readFile, mkdir, writeFile, mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createServer } from "node:http";
test("domain → generation → edit → QA → approval → independent export", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add a domain", exact: true }).click();
  const hostname = `fence-${Date.now()}.example`;
  await page.getByLabel("Domain hostname").fill(hostname);
  await page.getByRole("button", { name: "Add domain", exact: true }).click();
  await expect(page.getByText(hostname, { exact: true })).toBeVisible();
  await page
    .getByRole("row")
    .filter({ hasText: hostname })
    .getByRole("button", { name: "Create project" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Research", exact: true }),
  ).toBeVisible();
  await page
    .getByText("I reviewed the evidence statuses and assumptions.")
    .click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByRole("button", { name: "5. Disclosures" }).click();
  await page
    .getByText(
      "I accept the fixture disclosures and understand live publication is blocked.",
    )
    .click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByRole("button", { name: "6. Generate" }).click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByRole("button", { name: "Generate content", exact: true })
    .click();
  await expect(
    page.getByText("succeeded", { exact: true }).first(),
  ).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Content", exact: true }).click();
  const body = page
    .getByLabel("Page content (plain text, safely escaped)")
    .first();
  await body.fill(
    "My carefully edited introduction. Fixture demonstration content.",
  );
  await page.getByRole("button", { name: "Save content changes" }).click();
  await expect(page.getByText("All changes saved")).toBeVisible();
  await page
    .getByRole("button", { name: "Build & validate", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Quality checks", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Build review" })).toBeVisible(
    { timeout: 60000 },
  );
  const href = await page
    .getByRole("link", { name: "Open protected preview" })
    .getAttribute("href");
  const preview = await request.get(href!);
  expect(preview.headers()["x-robots-tag"]).toContain("noindex");
  expect(await preview.text()).toContain("My carefully edited introduction");
  expect((await request.get(`${href}style.css`)).status()).toBe(200);
  expect(
    (
      await request.get(href!, { headers: { host: "foreign.example" } })
    ).status(),
  ).toBe(404);
  const previewPage = await page.context().newPage();
  await previewPage.goto(`${href}calculators/`);
  await expect(
    previewPage.locator("form[data-calculator]").first().locator("output"),
  ).toContainText("5350.00 USD");
  await previewPage.close();
  await page
    .getByText(
      "I reviewed this exact preview, keyboard/mobile behavior, printed results, disclosures and evidence statuses for a local demonstration export.",
    )
    .click();
  await page.getByRole("button", { name: "Approve local export" }).click();
  const dl = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download website ZIP" }).click();
  const downloaded = await dl;
  const bytes = await readFile((await downloaded.path())!);
  const files = unzipSync(bytes);
  const root = await mkdtemp(path.join(os.tmpdir(), "rf-browser-export-"));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), content);
  }
  const server = createServer(async (req, res) => {
    try {
      let name = decodeURIComponent(
        new URL(req.url!, "http://localhost").pathname,
      );
      if (name.endsWith("/")) name += "index.html";
      const file = path.join(root, name);
      res.setHeader(
        "Content-Type",
        name.endsWith(".js")
          ? "text/javascript"
          : name.endsWith(".css")
            ? "text/css"
            : "text/html",
      );
      res.end(await readFile(file));
    } catch {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    const address = server.address() as { port: number };
    await page.goto(`http://127.0.0.1:${address.port}/calculators/`);
    await expect(
      page.locator("form[data-calculator]").first().locator("output"),
    ).toContainText("5350.00 USD");
    await page.getByLabel("Fence length (ft)").fill("200");
    await expect(
      page.locator("form[data-calculator]").first().locator("output"),
    ).toContainText("7050.00 USD");
    const resultDl = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download summary" })
      .first()
      .click();
    expect((await resultDl).suggestedFilename()).toBe(
      "fence-illustrative-result.txt",
    );
    await page.evaluate(() => {
      window.print = () => {
        document.body.dataset.printed = "yes";
      };
    });
    await page.getByRole("button", { name: "Print results" }).first().click();
    await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("link", { name: "Prepare a quote" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Demo User");
    await page.getByLabel("Email", { exact: true }).fill("demo@example.com");
    await page.getByLabel("Proposed length (ft)").fill("100");
    await page
      .getByLabel("I understand this demonstration sends nothing")
      .check();
    let transmissions = 0;
    page.on("request", (req) => {
      if (req.method() === "POST") transmissions++;
    });
    await page.getByRole("button", { name: "Validate demo request" }).click();
    await expect(page.locator("#quote-result")).toContainText(
      "Nothing was sent",
    );
    expect(transmissions).toBe(0);
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Plan a fence",
    );
    await page.screenshot({
      path: "data/standalone-mobile.png",
      fullPage: true,
    });
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test("API rejects invalid imports, cross-origin writes and stale downloads", async ({
  request,
}) => {
  const invalid = await request.post("/api/studio", {
    data: { action: "import", csv: "hostname\ninvalid" },
  });
  expect(invalid.status()).toBe(400);
  const crossOrigin = await request.post("/api/studio", {
    headers: { Origin: "https://foreign.example" },
    data: { action: "domain", hostname: "not-created.example" },
  });
  expect(crossOrigin.status()).toBe(400);
  const state = await (await request.get("/api/studio")).json();
  const approved = state.artifacts.find(
    (a: { approvedHash: string | null }) => a.approvedHash,
  );
  expect(approved).toBeTruthy();
  const project = state.projects.find(
    (p: { id: string }) => p.id === approved.projectId,
  );
  const save = await request.post("/api/studio", {
    data: {
      action: "save",
      projectId: project.id,
      revision: project.revision,
      site: { ...project.site, name: "Edited after local approval" },
    },
  });
  expect(save.status()).toBe(200);
  expect((await request.get(`/export/${approved.id}`)).status()).toBe(403);
  expect(
    (
      await request.post("/api/studio", {
        data: { action: "approve", id: approved.id, manualReviewed: true },
      })
    ).status(),
  ).toBe(400);
});
