import { siteSchema, nicheSchema, type Site, type Page } from "../schemas/index.ts";
import { registry } from "../modules/index.ts";
import { epoxySources, epoxyTemplates, type ResearchTemplate } from "./epoxy.ts";
export const fixtureSources: Site["sources"] = [
  {
    version: 1,
    id: "fixture-pricing-v1",
    title: "RankFactory illustrative pricing assumptions v1",
    status: "fixture",
    note: "Synthetic USD rates for demonstrating calculators. No market survey performed.",
  },
  {
    version: 1,
    id: "local-review",
    title: "Myrtle Beach / Horry County authority review required",
    status: "unverified",
    note: "Jurisdiction, setbacks, height limits, utility marking, HOA and permit rules must be confirmed with relevant authorities. No regulations asserted.",
  },
];
export function defaultSite(domain: string, niche: Site["niche"] = "fence"): Site {
  nicheSchema.parse(niche);
  const epoxy = niche === "epoxy";
  return siteSchema.parse({
    version: 1,
    domain,
    name: epoxy ? "Myrtle Beach Garage Floor Guide" : "Myrtle Beach Fence Guide",
    location: "Myrtle Beach, South Carolina",
    niche,
    color: "#176b58",
    modules: registry.map((m) => m.id),
    calculatorIds: epoxy ? ["epoxy"] : ["fence", "concrete", "stump"],
    canonical: `https://${domain}`,
    researchReviewed: false,
    disclosuresAccepted: false,
    wizardStep: 0,
    pages: [],
    sources: epoxy ? [fixtureSources[0], ...epoxySources] : fixtureSources,
    claims: [
      {
        version: 1,
        id: "pricing-assumption",
        text: "Calculator rates are synthetic demonstration assumptions.",
        sourceIds: ["fixture-pricing-v1"],
        status: "fixture",
        assumptions: [
          "No local price validation",
          "USD; excludes tax and site-specific work",
        ],
      },
      {
        version: 1,
        id: "permit-review",
        text: "Local requirements have not been verified.",
        sourceIds: ["local-review"],
        status: "unverified",
        assumptions: [
          "Confirm jurisdiction before using any planning information",
        ],
      },
    ],
    quoteMode: "demo",
    fixture: true,
  });
}
const templates: ResearchTemplate[] = [
  [
    "",
    "Plan a fence with fewer unknowns",
    "A practical starting point for your Myrtle Beach fence project.",
    "Start with your goals: privacy, pets, boundaries or curb appeal. Measure the proposed line and compare materials, maintenance and total project scope. This demonstration resource is educational; request a site assessment before committing to work.",
    ["local-review"],
  ],
  [
    "pricing",
    "Understand the full fence budget",
    "Illustrative costs and questions to ask before requesting a quote.",
    "Our fixture estimator uses $22 per foot for materials, $12 per foot for labor and $250 per gate. These are synthetic examples, not current local prices. Compare written scopes including removal, grading, hardware, access, cleanup and taxes.",
    ["fixture-pricing-v1"],
  ],
  [
    "materials",
    "Compare fence materials",
    "Trade-offs to discuss with a qualified installer.",
    "Wood can offer privacy with recurring finishing and maintenance. Vinyl may reduce finishing work but product quality varies. Aluminum provides open sightlines. Chain-link can serve utility needs. Coastal exposure, installation details and manufacturer specifications require project-specific assessment.",
    ["local-review"],
  ],
  [
    "permits",
    "Verify before you build",
    "Local authority and property review checklist.",
    "No local permit or setback rules have been verified for this example. Confirm your jurisdiction with the appropriate city or county office. Ask about permits, height, setbacks, easements, utility marking and HOA restrictions. Obtain a survey when boundaries are uncertain. Do not rely on this page as a statement of law.",
    ["local-review"],
  ],
  [
    "directory",
    "Find a verified professional",
    "A transparent directory starts with verified listings.",
    "No verified contractors are listed. No companies, reviews, licenses or endorsements have been invented. Independently check insurance, references, licensing where applicable and a written contract before hiring.",
    ["local-review"],
  ],
  [
    "calculators",
    "Explore illustrative estimates",
    "Three standalone calculators with transparent assumptions.",
    "Use these tools to understand the calculation, not to obtain a quote. All pricing is fixture data. Your results remain in your browser.",
    ["fixture-pricing-v1"],
  ],
  [
    "quote",
    "Prepare a quote request",
    "Demonstration form — nothing is sent.",
    "Practice preparing the details an installer might need. This form validates locally and never submits information. There is no contractor connection or promised response.",
    [],
  ],
  [
    "privacy",
    "Privacy review framework",
    "Draft framework requiring production review.",
    "This exported demonstration has no analytics, tracking, cookies or remote quote submission. Calculator values and form entries stay in the browser unless you choose to download a summary. Hosting may create access logs. Before production, identify the controller, contact details, vendors, retention, legal bases and user rights with qualified review. This framework is not a completed legal policy.",
    [],
  ],
  [
    "disclosure",
    "Referral & demonstration disclosure",
    "Understand this resource and its limitations.",
    "This is a fixture website generated by RankFactory. No active referral partnerships, paid placements or live lead routing exist. Future compensation and referral arrangements must be disclosed clearly before activation. Estimates are illustrative USD figures. Local facts and legal text require verification. Publication is blocked.",
    [],
  ],
];
const moduleFor: Record<string, string> = {
  pricing: "pricing",
  materials: "materials",
  permits: "permits",
  directory: "directory",
  calculators: "calculator",
  quote: "quote",
  privacy: "privacy",
  disclosure: "disclosure",
};
export function generatePages(
  site: Site,
  replaceEdited: string[] = [],
): Page[] {
  const selectedTemplates = site.niche === "epoxy"
    ? templates.map((template) => epoxyTemplates.find(([slug]) => slug === template[0]) ?? template)
    : templates;
  return selectedTemplates
    .filter(([slug]) => !slug || site.modules.includes(moduleFor[slug]))
    .map(([slug, title, description, body, sourceIds]) => {
      const existing = site.pages.find((p) => p.slug === slug);
      return existing?.edited && !replaceEdited.includes(slug)
        ? existing
        : {
            version: 1,
            slug,
            title,
            description,
            body,
            sourceIds,
            edited: false,
          };
    });
}
