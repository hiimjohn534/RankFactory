import { z } from "zod";
import { calculatorIdSchema } from "../schemas/index.ts";
export type Expr =
  | { op: "number"; value: number }
  | { op: "input"; name: string }
  | {
      op: "add" | "sub" | "mul" | "div" | "min" | "max" | "gt" | "lt" | "eq";
      args: [Expr, Expr];
    }
  | { op: "if"; args: [Expr, Expr, Expr] };
export const expressionSchema: z.ZodType<Expr> = z.lazy(() =>
  z.union([
    z.object({ op: z.literal("number"), value: z.number().finite() }).strict(),
    z.object({ op: z.literal("input"), name: z.string() }).strict(),
    z
      .object({
        op: z.enum([
          "add",
          "sub",
          "mul",
          "div",
          "min",
          "max",
          "gt",
          "lt",
          "eq",
        ]),
        args: z.tuple([expressionSchema, expressionSchema]),
      })
      .strict(),
    z
      .object({
        op: z.literal("if"),
        args: z.tuple([expressionSchema, expressionSchema, expressionSchema]),
      })
      .strict(),
  ]),
);
// This self-contained interpreter is bundled into exports. It never executes strings.
export function evaluate(
  expr: Expr,
  inputs: Record<string, number>,
  depth = 0,
): number {
  if (depth > 40) throw Error("Formula too deep");
  if (expr.op === "number") {
    if (!Number.isFinite(expr.value)) throw Error("Invalid constant");
    return expr.value;
  }
  if (expr.op === "input") {
    if (
      !Object.hasOwn(inputs, expr.name) ||
      !Number.isFinite(inputs[expr.name])
    )
      throw Error("Unknown input");
    return inputs[expr.name];
  }
  if (expr.op === "if")
    return evaluate(expr.args[0], inputs, depth + 1)
      ? evaluate(expr.args[1], inputs, depth + 1)
      : evaluate(expr.args[2], inputs, depth + 1);
  const a = evaluate(expr.args[0], inputs, depth + 1),
    b = evaluate(expr.args[1], inputs, depth + 1);
  let result: number;
  switch (expr.op) {
    case "add":
      result = a + b;
      break;
    case "sub":
      result = a - b;
      break;
    case "mul":
      result = a * b;
      break;
    case "div":
      if (b === 0) throw Error("Division by zero");
      result = a / b;
      break;
    case "min":
      result = Math.min(a, b);
      break;
    case "max":
      result = Math.max(a, b);
      break;
    case "gt":
      result = +(a > b);
      break;
    case "lt":
      result = +(a < b);
      break;
    case "eq":
      result = +(a === b);
      break;
    default:
      throw Error("Unsupported formula");
  }
  if (!Number.isFinite(result)) throw Error("Non-finite result");
  return result;
}
const n = (value: number): Expr => ({ op: "number", value }),
  i = (name: string): Expr => ({ op: "input", name }),
  mul = (a: Expr, b: Expr): Expr => ({ op: "mul", args: [a, b] }),
  add = (a: Expr, b: Expr): Expr => ({ op: "add", args: [a, b] });
export const calculatorSchema = z.object({
  version: z.literal(1),
  id: calculatorIdSchema,
  title: z.string(),
  currency: z.literal("USD"),
  provenance: z.string(),
  explanation: z.string(),
  inputs: z.array(
    z.object({
      name: z.string(),
      label: z.string(),
      unit: z.string(),
      min: z.number(),
      max: z.number(),
      default: z.number(),
    }),
  ),
  items: z.array(
    z.object({
      label: z.string(),
      unit: z.string(),
      expression: expressionSchema,
    }),
  ),
  total: expressionSchema,
});
export type Calculator = z.infer<typeof calculatorSchema>;
const fenceMaterial = mul(i("length"), i("rate")),
  fenceLabor = mul(i("length"), n(12));
const volume: Expr = {
  op: "div",
  args: [mul(mul(i("length"), i("width")), i("depth")), n(324)],
};
export const calculators: Calculator[] = [
  {
    version: 1,
    id: "fence",
    title: "Fence cost estimator",
    currency: "USD",
    provenance:
      "Fixture assumptions, not Myrtle Beach market prices. Source: fixture-pricing-v1.",
    explanation:
      "Length × material rate + length × $12 illustrative labor + gates × $250. Excludes removal, grading, tax and permits.",
    inputs: [
      {
        name: "length",
        label: "Fence length",
        unit: "ft",
        min: 1,
        max: 5000,
        default: 150,
      },
      {
        name: "rate",
        label: "Material rate",
        unit: "USD/ft",
        min: 1,
        max: 300,
        default: 22,
      },
      {
        name: "gates",
        label: "Gates",
        unit: "count",
        min: 0,
        max: 20,
        default: 1,
      },
    ],
    items: [
      { label: "Materials", unit: "USD", expression: fenceMaterial },
      { label: "Labor", unit: "USD", expression: fenceLabor },
      { label: "Gates", unit: "USD", expression: mul(i("gates"), n(250)) },
    ],
    total: add(add(fenceMaterial, fenceLabor), mul(i("gates"), n(250))),
  },
  {
    version: 1,
    id: "concrete",
    title: "Concrete volume & cost",
    currency: "USD",
    provenance:
      "Fixture rate; not a supplier quote. Source: fixture-pricing-v1.",
    explanation:
      "Length (ft) × width (ft) × depth (in) ÷ 324 = cubic yards. Volume × rate; no waste, delivery, reinforcement or labor.",
    inputs: [
      {
        name: "length",
        label: "Length",
        unit: "ft",
        min: 1,
        max: 1000,
        default: 10,
      },
      {
        name: "width",
        label: "Width",
        unit: "ft",
        min: 1,
        max: 1000,
        default: 10,
      },
      {
        name: "depth",
        label: "Depth",
        unit: "in",
        min: 1,
        max: 48,
        default: 4,
      },
      {
        name: "rate",
        label: "Concrete rate",
        unit: "USD/yd³",
        min: 1,
        max: 1000,
        default: 160,
      },
    ],
    items: [
      { label: "Volume", unit: "yd³", expression: volume },
      { label: "Concrete", unit: "USD", expression: mul(volume, i("rate")) },
    ],
    total: mul(volume, i("rate")),
  },
  {
    version: 1,
    id: "stump",
    title: "Stump grinding estimator",
    currency: "USD",
    provenance:
      "Fixture minimum and diameter rate. Source: fixture-pricing-v1.",
    explanation:
      "Maximum of $100 minimum or diameter × $5, multiplied by count. Excludes roots, access surcharges and debris removal.",
    inputs: [
      {
        name: "diameter",
        label: "Diameter",
        unit: "in",
        min: 1,
        max: 120,
        default: 24,
      },
      {
        name: "count",
        label: "Stumps",
        unit: "count",
        min: 1,
        max: 100,
        default: 1,
      },
    ],
    items: [
      {
        label: "Grinding",
        unit: "USD",
        expression: mul(
          { op: "max", args: [n(100), mul(i("diameter"), n(5))] },
          i("count"),
        ),
      },
    ],
    total: mul(
      { op: "max", args: [n(100), mul(i("diameter"), n(5))] },
      i("count"),
    ),
  },
  {
    version: 1,
    id: "epoxy",
    title: "Garage floor coating estimator",
    currency: "USD",
    provenance:
      "Synthetic demonstration rates; not Myrtle Beach prices or an installer quote. Source: fixture-pricing-v1.",
    explanation:
      "Length × width = floor area. Area × illustrative coating rate + area × illustrative preparation rate + repair allowance. Rates are invented examples. Excludes tax, moisture mitigation, coating removal, stairs, vertical surfaces and minimum job charges unless added to your allowance. Do not add preparation twice if your quoted rate already includes it.",
    inputs: [
      { name: "length", label: "Garage length", unit: "ft", min: 1, max: 500, default: 20 },
      { name: "width", label: "Garage width", unit: "ft", min: 1, max: 500, default: 20 },
      { name: "rate", label: "Illustrative coating rate", unit: "USD/ft²", min: 0, max: 100, default: 4 },
      { name: "prepRate", label: "Illustrative preparation rate", unit: "USD/ft²", min: 0, max: 100, default: 1 },
      { name: "repairs", label: "Illustrative repair allowance", unit: "USD", min: 0, max: 100000, default: 0 },
    ],
    items: [
      { label: "Floor area", unit: "ft²", expression: mul(i("length"), i("width")) },
      { label: "Coating", unit: "USD", expression: mul(mul(i("length"), i("width")), i("rate")) },
      { label: "Preparation", unit: "USD", expression: mul(mul(i("length"), i("width")), i("prepRate")) },
      { label: "Repair allowance", unit: "USD", expression: i("repairs") },
    ],
    total: add(mul(mul(i("length"), i("width")), add(i("rate"), i("prepRate"))), i("repairs")),
  },
].map((c) => calculatorSchema.parse(c));
export function calculate(c: Calculator, inputs: Record<string, number>) {
  for (const f of c.inputs)
    if (
      !Number.isFinite(inputs[f.name]) ||
      inputs[f.name] < f.min ||
      inputs[f.name] > f.max ||
      (["count"].includes(f.unit) && !Number.isInteger(inputs[f.name]))
    )
      throw Error(`${f.label} must be ${f.min}–${f.max} ${f.unit}`);
  return {
    items: c.items.map((x) => ({
      label: x.label,
      unit: x.unit,
      value: evaluate(x.expression, inputs),
    })),
    total: evaluate(c.total, inputs),
    currency: c.currency,
  };
}
