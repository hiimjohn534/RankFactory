import type { Site } from "../schemas/index.ts";

export type ResearchTemplate = [string, string, string, string, string[]];

// Provider pages establish what those providers advertise. They do not establish
// market prices, our capabilities, or independently verified technical claims.
export const epoxySources: Site["sources"] = [
  {
    version: 1,
    id: "local-review",
    title: "Myrtle Beach garage coating project review required",
    status: "unverified",
    note: "Confirm property jurisdiction, applicable approvals, slab condition, moisture testing and the selected manufacturer's instructions. No permit rules or technical specifications have been verified.",
  },
  {
    version: 1,
    id: "bakerss-services",
    title: "Bakerss: advertised epoxy flooring services",
    url: "https://www.bakerss.com/services/epoxy-flooring/",
    status: "unverified",
    note: "Read 2026-12-07. Provider advertises garage, flake and metallic flooring, with custom quotes based on project scope. Advertising is not independent verification or a partnership. No local price table established.",
  },
  {
    version: 1,
    id: "ehpro-services",
    title: "EH PRO: advertised floor coating services",
    url: "https://www.ehprosc.com/epoxy-floor-coating/",
    status: "unverified",
    note: "Read 2026-12-07. Provider advertises garage coatings, concrete preparation and repair, plus stain/sealer alternatives. Confirm details directly. No endorsement, partnership or independent technical verification.",
  },
];

export const epoxyTemplates: ResearchTemplate[] = [
  [
    "",
    "Plan your Myrtle Beach garage floor coating",
    "Compare project scopes, prepare questions and explore an illustrative garage floor budget.",
    "Start with how you use the garage: parking, storage, a workshop or a mixed space. Measure the floor and photograph cracks, stains and any existing coating before discussing the project with an installer.\n\nLocal provider pages advertise garage coatings and decorative finishes. That establishes a useful research starting point, not a recommendation or a service offered by this website. No installer has been engaged or verified for this resource.\n\nAsk each bidder to describe the preparation, repairs, complete coating system, finish, cleanup and return-to-use instructions in writing. Compare the same measured area and scope across bids. Use the cost guide and calculator to organize assumptions; their sample rates are invented and are not Myrtle Beach market data. This is an educational demonstration, not a contractor service.",
    ["bakerss-services", "ehpro-services", "fixture-pricing-v1"],
  ],
  [
    "pricing",
    "Garage floor coating cost: compare the scope",
    "A budgeting worksheet with explicit assumptions, not a local price survey.",
    "There is no verified Myrtle Beach installed price range in this resource. Obtain written bids for your measured floor before setting a budget.\n\nThe demonstration calculator multiplies length by width, then applies separate coating and preparation rates and adds a repair allowance. Its invented defaults are $4 per square foot for coating and $1 per square foot for preparation, with no repair allowance. A 20 by 20 foot rectangle therefore produces an illustrative $2,000, not a quote or an expected local price. Replace the assumptions with an installer's scoped figures. If a rate includes preparation, enter zero for the separate preparation rate to avoid counting it twice.\n\nList old-coating removal, crack repair, moisture-related work, vertical surfaces, stairs, moving stored items, taxes and any minimum job charge separately. The rectangular measurement does not account for cutouts or complex floor shapes. Record exclusions and change-order terms before comparing totals.",
    ["fixture-pricing-v1"],
  ],
  [
    "materials",
    "Epoxy vs polyaspartic: compare complete systems",
    "Questions for comparing base coats, decorative finishes and topcoats.",
    "Do not select a floor from a coating name alone. Ask the installer to identify each proposed product and its role: primer, base coat, decorative layer and topcoat. Have the installer explain whether the proposal uses epoxy, polyaspartic, polyurea or another specified material at each stage.\n\nRequest the manufacturer's current technical and care documents. Ask about suitability for your slab, indoor or exterior exposure, moisture conditions, texture when wet, cleaning products and repair options. Compare a physical finish sample when possible. No product performance, slip rating or warranty has been verified here.\n\nAvoid treating a one-day installation advertisement as a guaranteed vehicle return time. Get separate written instructions for foot traffic, moving storage back and parking vehicles, based on the actual products and conditions. For a different appearance, ask whether stain and sealer is an appropriate alternative; EH PRO advertises that service alongside coatings. This page does not recommend a specific system.",
    ["ehpro-services", "local-review"],
  ],
  [
    "permits",
    "Confirm your garage project requirements",
    "A property, authority and installer checklist without invented local rules.",
    "No local permit requirement, exemption or building rule has been verified for this demonstration. Identify the property's actual city or county jurisdiction before asking the relevant office what applies to the proposed work. Do not infer jurisdiction from a Myrtle Beach mailing address alone. Check association restrictions where relevant.\n\nGive the installer photos, measurements and information about existing coatings, leaks, visible damage and the garage's intended use. Ask who evaluates moisture and slab suitability and how unsuitable conditions would change the scope. Request the product-specific preparation and installation plan.\n\nConfirm how belongings will be moved, access will be managed and the work area will be protected. Ask for a written schedule, cleanup scope, care instructions and warranty terms. These are questions for review, not technical instructions or legal advice.",
    ["local-review"],
  ],
  [
    "directory",
    "Choose a garage floor installer carefully",
    "No verified partners or contractor recommendations are listed.",
    "This resource has no active installer partnership, verified contractor listing or lead-routing arrangement. Companies cited in research are sources, not endorsements or businesses represented by this website. No reviews, credentials, project photos or years in business have been invented.\n\nWhen comparing installers, ask for recent examples of similar garage work, references you can check, appropriate insurance and licensing where applicable, and the actual product names in the proposal. Confirm who performs the work and handles any warranty claim. Compare written preparation, repair, finish, timing and exclusion details before choosing a provider.",
    ["local-review"],
  ],
  [
    "calculators",
    "Garage floor area and illustrative cost estimator",
    "Measure a rectangle and see how your assumptions affect the budget.",
    "Enter the garage's length and width in feet. The calculator shows floor area in square feet, separate coating and preparation amounts, an optional repair allowance and the total in USD. All default rates are invented demonstration figures, not local prices.\n\nFor an irregular floor, calculate each rectangular section separately and reconcile the total measured area with your installer. Replace sample rates with a written scope; enter zero for separate preparation when it is already included in a combined rate. The result does not establish slab suitability, product coverage, a project schedule or a binding quote. Values stay in this browser, and the summary can be printed or downloaded.",
    ["fixture-pricing-v1"],
  ],
  [
    "quote",
    "Prepare your garage floor quote details",
    "A local demonstration form; no request is sent to an installer.",
    "Prepare the approximate floor area, property location, photos of the current slab, known repairs or coatings, preferred finish and desired timing before requesting a real assessment. Note whether you need help moving stored items and when vehicles must return. Ask the installer to confirm the area and full scope.\n\nThe demonstration below only validates the entered fields in your browser. It does not send, store or route your information, book work or promise a response. There is no active referral partner. Do not enter sensitive property or personal information into this example.",
    [],
  ],
];
