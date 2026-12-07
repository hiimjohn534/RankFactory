import { load } from "cheerio";
import type { Site, Finding } from "../schemas/index.ts";
import { registry, resolveModules } from "../modules/index.ts";
import {
  calculators,
  calculate,
  calculatorSchema,
} from "../calculators/index.ts";
export function validateSite(
  site: Site,
  files: Record<string, string>,
): Finding[] {
  const out: Finding[] = [];
  const add = (
    code: string,
    severity: Finding["severity"],
    message: string,
    scope: Finding["scope"] = "export",
    automated = true,
  ) => out.push({ version: 1, code, severity, message, scope, automated });
  if (!site.pages.length) add("content", "critical", "No generated content");
  if (!site.sources.length || !site.claims.length)
    add(
      "research-missing",
      "critical",
      "Research sources and explicit claims are required",
    );
  const canonical = new URL(site.canonical);
  if (
    canonical.hostname !== site.domain ||
    canonical.pathname !== "/" ||
    canonical.search ||
    canonical.hash ||
    canonical.username ||
    canonical.password
  )
    add(
      "canonical-configuration",
      "critical",
      "Canonical must be a root URL matching the project domain, without credentials, query or fragment",
    );
  if (new Set(site.pages.map((p) => p.slug)).size !== site.pages.length)
    add("duplicate-pages", "critical", "Page paths must be unique");
  for (const required of [
    "branding",
    "navigation",
    "seo",
    "education",
    "privacy",
    "disclosure",
  ])
    if (!site.modules.includes(required))
      add("module-required", "critical", `Required module: ${required}`);
  try {
    const resolved = resolveModules(site.modules);
    if (resolved.some((m) => !site.modules.includes(m)))
      add("dependencies", "critical", "Missing module dependencies");
  } catch (e) {
    add("dependencies", "critical", (e as Error).message);
  }
  if (!site.researchReviewed)
    add(
      "research-review",
      "critical",
      "Review the research and assumptions before approval",
    );
  if (!site.disclosuresAccepted)
    add(
      "disclosures-review",
      "critical",
      "Accept demonstration disclosures before approval",
    );
  for (const claim of site.claims)
    for (const id of claim.sourceIds)
      if (!site.sources.some((s) => s.id === id))
        add("claim-source", "critical", `Unknown source ${id}`);
  for (const page of site.pages) {
    if (
      !["quote", "privacy", "disclosure"].includes(page.slug) &&
      !page.sourceIds.length
    )
      add(
        "page-evidence",
        "critical",
        `Missing evidence references for ${page.title}`,
      );
    for (const id of page.sourceIds)
      if (!site.sources.some((s) => s.id === id))
        add("page-source", "critical", `Unknown source ${id}`);
    const name = page.slug ? `${page.slug}/index.html` : "index.html";
    if (!files[name]) {
      add("page-missing", "critical", `Missing ${name}`);
      continue;
    }
    const $ = load(files[name]);
    if (
      $("h1").length !== 1 ||
      !$("title").text() ||
      !$('meta[name="description"]').attr("content")
    )
      add(
        "metadata",
        "critical",
        `Missing title, description or one H1 in ${name}`,
      );
    if (!$("html").attr("lang") || !$("main").length)
      add("a11y-structure", "critical", `Missing language or main in ${name}`);
    if ($('meta[name="robots"]').attr("content") !== "noindex, nofollow")
      add("noindex", "critical", `Missing noindex in ${name}`);
    if (
      $('link[rel="canonical"]').attr("href") !==
      `${site.canonical.replace(/\/$/, "")}/${page.slug ? page.slug + "/" : ""}`
    )
      add("canonical", "critical", `Canonical mismatch in ${name}`);
    if (!$("body").text().includes("demonstration"))
      add("disclosure", "critical", `Missing demonstration label in ${name}`);
    $('a[href],script[src],link[rel="stylesheet"]').each((_, el) => {
      const ref = $(el).attr("href") ?? $(el).attr("src") ?? "";
      if (/^(https?:|mailto:|#|data:)/.test(ref)) return;
      const base = page.slug ? `${page.slug}/` : "";
      const normalized = new URL(
        ref,
        "https://export.invalid/" + base,
      ).pathname.slice(1);
      const target = normalized.endsWith("/")
        ? normalized + "index.html"
        : normalized;
      if (!Object.hasOwn(files, target))
        add("link", "critical", `Broken local resource ${ref} in ${name}`);
    });
    $("img").each((_, el) => {
      if ($(el).attr("alt") === undefined)
        add("a11y-image", "critical", `Missing alt in ${name}`);
    });
    $("input").each((_, el) => {
      const id = $(el).attr("id");
      if (!id || !$(`label[for="${id}"]`).length)
        add("a11y-label", "critical", `Unlabelled input in ${name}`);
    });
    if ($("form[action]").length)
      add("form-transmission", "critical", "Demo form has a remote action");
  }
  for (const m of registry.filter((m) => site.modules.includes(m.id))) {
    const slug: Record<string, string> = {
      education: "",
      pricing: "pricing",
      materials: "materials",
      permits: "permits",
      directory: "directory",
      calculator: "calculators",
      quote: "quote",
      privacy: "privacy",
      disclosure: "disclosure",
    };
    if (m.id in slug && !site.pages.some((p) => p.slug === slug[m.id]))
      add("module-content", "critical", `Missing content for ${m.id}`);
  }
  if (
    !files["sitemap.xml"] ||
    !site.pages.every((p) =>
      files["sitemap.xml"].includes(
        `${site.canonical.replace(/\/$/, "")}/${p.slug ? p.slug + "/" : ""}`,
      ),
    )
  )
    add("sitemap", "critical", "Incomplete sitemap");
  for (const id of site.calculatorIds) {
    try {
      const c = calculatorSchema.parse(calculators.find((c) => c.id === id));
      calculate(
        c,
        Object.fromEntries(c.inputs.map((i) => [i.name, i.default])),
      );
    } catch (e) {
      add("calculator", "critical", (e as Error).message);
    }
  }
  if (!files["calculator.js"] || !files["config.json"])
    add("assets", "critical", "Missing standalone assets");
  add(
    "fixture-publication",
    "warning",
    "Fixture websites cannot be published live",
    "publication",
  );
  if (site.sources.some((s) => s.status !== "verified"))
    add(
      "sources-unverified",
      "warning",
      "Research includes fixture or unverified sources; local facts require verification",
      "publication",
    );
  add(
    "manual-accessibility",
    "manual",
    "Review keyboard use, screen-reader output, mobile layout and printed results",
    "export",
    false,
  );
  add(
    "legal-review",
    "manual",
    "Verify privacy text, consent, local facts and referral arrangements before production",
    "publication",
    false,
  );
  return out;
}
