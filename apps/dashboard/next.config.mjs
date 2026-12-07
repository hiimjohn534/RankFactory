import path from "node:path";
// Fail before Next binds a production listener. Instrumentation also protects
// embedded runtimes; that hook alone does not force next start to exit.
if (process.env.NODE_ENV === "production" && process.argv.includes("start")) {
  if (process.env.AUTH_MODE !== "supabase")
    throw new Error("Production startup blocked: AUTH_MODE=supabase is required");
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY)
    throw new Error("Production startup blocked: Supabase authentication configuration is required");
}
export default {
  skipTrailingSlashRedirect: true,
  serverExternalPackages: [
    "astro",
    "esbuild",
    "cheerio",
    "fflate",
    "@supabase/supabase-js",
  ],
  outputFileTracingRoot: path.resolve("../.."),
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
