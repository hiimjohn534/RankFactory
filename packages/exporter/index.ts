import { mkdir, writeFile, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { build as bundle } from "esbuild";
import { zipSync, strToU8 } from "fflate";
import { siteSchema, type Site } from "../schemas/index.ts";
import { calculators } from "../calculators/index.ts";
import { validateSite } from "../validation/index.ts";
export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const style = `:root{font-family:system-ui,sans-serif;color:#20352f;background:#f5f5ef;line-height:1.7}body{margin:0}header,main,footer{max-width:1060px;margin:auto;padding:28px}header{border-bottom:1px solid #ccd5cb}nav{display:flex;gap:18px;flex-wrap:wrap}a{color:var(--brand);text-underline-offset:4px}h1{font-size:clamp(2rem,5vw,3.8rem);line-height:1.12;max-width:850px}h2{line-height:1.2}p{max-width:780px;white-space:pre-line}.banner{background:#f6dfad;padding:12px 28px;font-size:14px;text-align:center}.eyebrow{letter-spacing:.15em;text-transform:uppercase;font-size:12px;font-weight:700}article,form{background:white;border:1px solid #d5ddd4;padding:28px;border-radius:12px;margin:24px 0}label{display:block;margin:12px 0 4px}input,button{font:inherit;padding:10px;border-radius:6px;border:1px solid #a9b9ae;max-width:100%;box-sizing:border-box}input{display:block;width:340px}button{background:var(--brand);color:white;cursor:pointer;margin:12px 8px 0 0}output{display:block;white-space:pre-wrap;margin:20px 0;font-size:14px}footer{font-size:13px;border-top:1px solid #ccd5cb}.sources{font-size:14px}.skip{position:absolute;left:-10000px}.skip:focus{left:10px;background:white;padding:12px}a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #da8b24;outline-offset:3px}@media(max-width:600px){header,main,footer{padding:20px}form{padding:18px}nav{gap:12px}}@media print{header,nav,button,.banner,.skip{display:none}body{background:white}form{break-inside:avoid}main{padding:0}output{font-size:12px}}`;
export function pageHtml(site: Site, page: Site["pages"][number]) {
  const e = escapeHtml,
    rel = page.slug ? "../" : "./";
  const nav = site.pages
    .map(
      (p) =>
        `<a href="${rel}${p.slug ? p.slug + "/" : "index.html"}">${e(p.slug ? p.title.split(" ").slice(0, 3).join(" ") : "Home")}</a>`,
    )
    .join("");
  let extra = "";
  if (page.slug === "calculators")
    extra = calculators
      .filter((c) => site.calculatorIds.includes(c.id))
      .map(
        (c) =>
          `<form data-calculator="${e(JSON.stringify(c))}"><h2>${e(c.title)}</h2><p>${e(c.provenance)}</p>${c.inputs.map((f) => `<label for="${c.id}-${f.name}">${e(f.label)} (${e(f.unit)})</label><input id="${c.id}-${f.name}" name="${f.name}" type="number" step="${f.unit === "count" ? 1 : "any"}" min="${f.min}" max="${f.max}" value="${f.default}" required>`).join("")}<button type="submit">Calculate</button><button type="button" data-print>Print results</button><button type="button" data-download>Download summary</button><output aria-live="polite"></output><p>${e(c.explanation)}</p></form>`,
      )
      .join("");
  if (page.slug === "quote") {
    const epoxy = site.niche === "epoxy";
    extra =
      `<form id="quote-form"><label for="quote-name">Name</label><input id="quote-name" name="name" required maxlength="100" autocomplete="name"><label for="quote-email">Email</label><input id="quote-email" name="email" type="email" required autocomplete="email"><label for="quote-${epoxy ? "area" : "length"}">${epoxy ? "Approximate floor area (ft²)" : "Proposed length (ft)"}</label><input id="quote-${epoxy ? "area" : "length"}" name="${epoxy ? "area" : "length"}" type="number" step="any" min="1" max="${epoxy ? 250000 : 5000}" required><label for="quote-consent">I understand this demonstration sends nothing</label><input id="quote-consent" name="consent" type="checkbox" required><button type="submit">Validate demo request</button><output id="quote-result" aria-live="polite"></output></form>`;
  }
  const sources = page.sourceIds
    .map((id) => site.sources.find((s) => s.id === id))
    .filter((s) => !!s)
    .map(
      (s) =>
        `<li>${e(s.title)} — ${e(s.status)}. ${e(s.note)}${s.url ? ` <a href="${e(s.url)}">Source</a>` : ""}</li>`,
    )
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${e(page.title)} | ${e(site.name)}</title><meta name="description" content="${e(page.description)}"><link rel="canonical" href="${e(site.canonical.replace(/\/$/, ""))}/${page.slug ? page.slug + "/" : ""}"><link rel="stylesheet" href="${rel}style.css"></head><body style="--brand:${e(site.color)}"><a class="skip" href="#main">Skip to content</a><div class="banner">Fixture demonstration · Illustrative USD pricing · Local information unverified · Not a contractor service</div><header><strong>${e(site.name)}</strong><nav aria-label="Main navigation">${nav}</nav></header><main id="main"><p class="eyebrow">${e(site.location)} / planning resource</p><h1>${e(page.title)}</h1><p>${e(page.description)}</p><article><p>${e(page.body)}</p></article>${extra}${sources ? `<section class="sources"><h2>Sources & evidence</h2><ul>${sources}</ul></section>` : ""}</main><footer><p>Independent educational demonstration. No verified contractors or active referrals. Pricing is illustrative; publication is blocked.</p><a href="${rel}privacy/">Privacy framework</a> · <a href="${rel}disclosure/">Referral disclosure</a></footer><script src="${rel}calculator.js" defer></script></body></html>`;
}
export async function readTree(
  dir: string,
  prefix = "",
): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const name = prefix + entry.name;
    if (entry.isDirectory())
      Object.assign(
        files,
        await readTree(path.join(dir, entry.name), name + "/"),
      );
    else files[name] = await readFile(path.join(dir, entry.name), "utf8");
  }
  return files;
}
export function hashFiles(files: Record<string, string>) {
  return createHash("sha256")
    .update(
      JSON.stringify(
        Object.entries(files).sort(([a], [b]) => a.localeCompare(b)),
      ),
    )
    .digest("hex");
}
export async function buildExport(input: Site, root: string) {
  const site = siteSchema.parse(structuredClone(input));
  const src = path.join(root, "astro");
  const out = path.join(root, "site");
  await mkdir(path.join(src, "src", "pages"), { recursive: true });
  await mkdir(path.join(src, "public"), { recursive: true });
  if (!site.pages.length) throw Error("Generate content before building");
  process.env.ASTRO_TELEMETRY_DISABLED = "1";
  const { build: astroBuild } = await import("astro");
  // Each build has its own Astro source tree and immutable snapshot. HTML is escaped before set:html.
  await writeFile(
    path.join(src, "package.json"),
    JSON.stringify({ type: "module", name: "rankfactory-generated" }),
  );
  await writeFile(
    path.join(src, "src", "pages", "[...slug].astro"),
    `---\nimport data from '../../site.json';\nexport function getStaticPaths(){return data.pages.map(p=>({params:{slug:p.slug||undefined},props:{html:p.html}}));}\nconst {html}=Astro.props;\n---\n<Fragment set:html={html} />`,
  );
  await writeFile(
    path.join(src, "site.json"),
    JSON.stringify({
      pages: site.pages.map((p) => ({ slug: p.slug, html: pageHtml(site, p) })),
    }),
  );
  await writeFile(path.join(src, "public", "style.css"), style);
  await bundle({
    entryPoints: [fileURLToPath(new URL("./browser.ts", import.meta.url))],
    outfile: path.join(src, "public", "calculator.js"),
    bundle: true,
    platform: "browser",
    format: "iife",
    minify: true,
  });
  await writeFile(
    path.join(src, "public", "config.json"),
    JSON.stringify(
      {
        version: 1,
        fixture: true,
        publicationBlocked: true,
        site,
        calculators: calculators.filter((c) =>
          site.calculatorIds.includes(c.id),
        ),
      },
      null,
      2,
    ),
  );
  await writeFile(
    path.join(src, "public", "robots.txt"),
    "User-agent: *\nDisallow: /\n",
  );
  await writeFile(
    path.join(src, "public", "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${site.pages.map((p) => `<url><loc>${escapeHtml(site.canonical.replace(/\/$/, ""))}/${p.slug ? p.slug + "/" : ""}</loc></url>`).join("")}</urlset>`,
  );
  await astroBuild({
    root: src,
    outDir: out,
    output: "static",
    logLevel: "error",
    site: site.canonical,
    configFile: false,
  });
  const files = await readTree(out);
  const hash = hashFiles(files),
    findings = validateSite(site, files);
  const zipPath = path.join(root, "website.zip");
  await writeFile(
    zipPath,
    zipSync(
      Object.fromEntries(
        Object.entries(files).map(([k, v]) => [k, strToU8(v)]),
      ),
    ),
  );
  return { directory: out, zipPath, hash, findings };
}
