import { test, expect } from "@playwright/test";
test("operator signs in, stays signed in after reload, and signs out without exposing tokens", async ({
  page,
  context,
  request,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect((await request.get("/api/studio")).status()).toBe(401);
  await page.getByLabel("Email", { exact: true }).fill("operator@example.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Check your email and password" }),
  ).toBeVisible();
  await page
    .getByLabel("Password", { exact: true })
    .fill("correct-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Build something useful." }),
  ).toBeVisible();
  const cookies = (await context.cookies()).filter((c) =>
    c.name.startsWith("sb-"),
  );
  expect(cookies.length).toBeGreaterThan(0);
  expect(cookies.every((c) => c.httpOnly)).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "access_token",
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Build something useful." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(
    (await context.cookies()).filter((c) => c.name.startsWith("sb-")),
  ).toHaveLength(0);
});
test("an authenticated account without membership cannot enter the workspace", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill("outside@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("correct-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "no RankFactory organization membership" }),
  ).toBeVisible();
  expect(
    (await page.context().cookies()).filter((c) => c.name.startsWith("sb-")),
  ).toHaveLength(0);
});
