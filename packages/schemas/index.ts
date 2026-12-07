import { z } from "zod";
const httpUrl = z
  .string()
  .url()
  .refine((s) => /^https?:\/\//.test(s), "HTTP(S) URL required");
export const version = z.literal(1).default(1);
export const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .regex(
    /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
    "Enter a hostname only, such as example.com",
  );
export const moneySchema = z.object({
  amount: z.number().finite().nonnegative(),
  currency: z.literal("USD"),
  kind: z.enum(["actual", "illustrative"]),
});
export const sourceSchema = z.object({
  version,
  id: z.string(),
  title: z.string().min(1),
  url: httpUrl.optional(),
  status: z.enum(["fixture", "unverified", "verified"]),
  note: z.string(),
  reviewedAt: z.string().optional(),
});
export const claimSchema = z.object({
  version,
  id: z.string(),
  text: z.string(),
  sourceIds: z.array(z.string()).min(1),
  status: z.enum(["fixture", "unverified", "verified"]),
  assumptions: z.array(z.string()),
});
export const pageSchema = z.object({
  version,
  slug: z.string().regex(/^[a-z0-9-]*$/),
  title: z.string().min(1).max(150),
  description: z.string().min(1).max(300),
  body: z.string().min(1).max(30000),
  sourceIds: z.array(z.string()),
  edited: z.boolean().default(false),
});
export const nicheSchema = z.enum(["fence", "epoxy"]);
export const calculatorIdSchema = z.enum(["fence", "concrete", "stump", "epoxy"]);
export const siteSchema = z.object({
  version,
  domain: domainSchema,
  name: z.string().min(1).max(100),
  location: z.string().min(1).max(100),
  niche: nicheSchema,
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  modules: z.array(z.string()).min(1),
  calculatorIds: z.array(calculatorIdSchema).min(1),
  canonical: httpUrl,
  researchReviewed: z.boolean(),
  disclosuresAccepted: z.boolean(),
  wizardStep: z.number().int().min(0).max(6),
  pages: z.array(pageSchema),
  sources: z.array(sourceSchema),
  claims: z.array(claimSchema),
  quoteMode: z.literal("demo"),
  fixture: z.literal(true),
});
export type Site = z.infer<typeof siteSchema>;
export type Page = z.infer<typeof pageSchema>;
export const findingSchema = z.object({
  version,
  code: z.string(),
  severity: z.enum(["critical", "warning", "manual"]),
  message: z.string(),
  scope: z.enum(["export", "publication"]),
  automated: z.boolean(),
});
export type Finding = z.infer<typeof findingSchema>;
export const jobSchema = z.object({
  version,
  id: z.string(),
  projectId: z.string(),
  type: z.enum(["generate", "build", "simulate"]),
  state: z.enum(["queued", "running", "succeeded", "failed", "cancelled"]),
  phase: z.string(),
  attempt: z.number().int().nonnegative(),
  maxAttempts: z.number().int().min(1).max(10),
  cancelRequested: z.boolean(),
  timeoutMs: z.number().int().min(1).max(600000),
  idempotencyKey: z.string(),
  input: z.record(z.unknown()),
  output: z.record(z.unknown()),
  logs: z.array(z.string()),
  cost: moneySchema,
  startedAt: z.number().nullable(),
  updatedAt: z.number(),
});
export type Job = z.infer<typeof jobSchema>;
export const scheduleSchema = z.object({
  version,
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  enabled: z.boolean(),
  intervalHours: z.union([z.literal(24), z.literal(168)]),
  nextRunAt: z.number().int().positive(),
  lastEnqueuedAt: z.number().int().nonnegative().nullable(),
  reviewMode: z.literal("draft"),
});
export type Schedule = z.infer<typeof scheduleSchema>;
export const artifactSchema = z.object({
  version,
  id: z.string(),
  projectId: z.string(),
  revision: z.number().int(),
  snapshot: siteSchema,
  hash: z.string(),
  createdAt: z.string(),
  findings: z.array(findingSchema),
  approvedHash: z.string().nullable(),
  directory: z.string(),
  zipPath: z.string(),
});
export type Artifact = z.infer<typeof artifactSchema>;
export const manifestSchema = z.object({
  version,
  id: z.string(),
  label: z.string(),
  inputs: z.array(z.string()),
  dependencies: z.array(z.string()),
  configuration: z.record(z.unknown()),
  renderer: z.string(),
  validation: z.array(z.string()),
  disclosures: z.array(z.string()),
  maintenance: z.string(),
});
