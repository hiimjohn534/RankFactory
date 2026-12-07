import { test, expect } from "@playwright/test";
test("scheduled draft refresh can be enabled, executed and paused from the dashboard", async ({
  page,
  request,
}) => {
  const domain = await (
    await request.post("/api/studio", {
      data: { action: "domain", hostname: `scheduled-${Date.now()}.example` },
    })
  ).json();
  const project = await (
    await request.post("/api/studio", {
      data: { action: "project", domainId: domain.result.id },
    })
  ).json();
  const id = project.result.id;
  await page.goto("/");
  await page.getByRole("button", { name: "Content", exact: true }).click();
  await page.getByLabel("Selected project").selectOption(id);
  await page.getByLabel("Enable scheduled draft refresh").check();
  const when = new Date(Date.now() - 60000);
  const local = new Date(when.getTime() - when.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  await page.getByLabel("Next refresh (your browser's local time)").fill(local);
  await page.getByRole("button", { name: "Save schedule" }).click();
  await expect
    .poll(
      async () => {
        const state = await (await request.get("/api/studio")).json();
        return state.jobs.find(
          (j: { projectId: string; state: string }) => j.projectId === id,
        )?.state;
      },
      { timeout: 30000 },
    )
    .toBe("succeeded");
  const state = await (await request.get("/api/studio")).json();
  expect(
    state.projects.find((p: { id: string }) => p.id === id).site.pages,
  ).toHaveLength(9);
  expect(
    state.artifacts.filter((a: { projectId: string }) => a.projectId === id),
  ).toHaveLength(0);
  await page.getByLabel("Enable scheduled draft refresh").uncheck();
  await page.getByRole("button", { name: "Save schedule" }).click();
  await expect
    .poll(async () => {
      const state = await (await request.get("/api/studio")).json();
      return state.schedules.find(
        (s: { projectId: string; enabled: boolean }) => s.projectId === id,
      )?.enabled;
    })
    .toBe(false);
});
