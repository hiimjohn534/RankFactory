import { manifestSchema } from "../schemas/index.ts";
const definitions: [string, string, string[], string[]][] = [
  ["branding", "Brand identity", [], []],
  ["navigation", "Navigation", ["branding"], []],
  ["seo", "Search metadata", ["navigation"], ["Fixture sites remain noindex"]],
  ["education", "Educational content", ["seo"], ["General planning guidance"]],
  ["pricing", "Pricing guide", ["education"], ["Fixture prices only"]],
  [
    "materials",
    "Material comparison",
    ["education"],
    ["Suitability requires site review"],
  ],
  ["calculator", "Calculators", ["pricing"], ["Illustrative USD estimates"]],
  [
    "permits",
    "Permit information",
    ["education"],
    ["Local requirements unverified"],
  ],
  [
    "directory",
    "Contractor directory",
    ["education"],
    ["No verified listings"],
  ],
  [
    "privacy",
    "Privacy framework",
    ["navigation"],
    ["Production legal review required"],
  ],
  [
    "disclosure",
    "Referral disclosure",
    ["privacy"],
    ["No active paid referrals"],
  ],
  [
    "quote",
    "Demo quote intake",
    ["privacy", "disclosure"],
    ["No information transmitted"],
  ],
];
export const registry = definitions.map(
  ([id, label, dependencies, disclosures]) =>
    manifestSchema.parse({
      version: 1,
      id,
      label,
      dependencies,
      disclosures,
      inputs: ["site", "sources"],
      configuration: { enabled: true },
      renderer: `astro:${id}`,
      validation: ["present", "disclosed", "accessible"],
      maintenance: "Review before publication and quarterly thereafter.",
    }),
);
export function resolveModules(ids: string[]): string[] {
  const result = new Set<string>(),
    visiting = new Set<string>();
  function visit(id: string) {
    if (result.has(id)) return;
    if (visiting.has(id)) throw Error("Circular dependency");
    const m = registry.find((x) => x.id === id);
    if (!m) throw Error(`Unknown module: ${id}`);
    visiting.add(id);
    m.dependencies.forEach(visit);
    visiting.delete(id);
    result.add(id);
  }
  ids.forEach(visit);
  return [...result];
}
