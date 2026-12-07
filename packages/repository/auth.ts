import { createClient } from "@supabase/supabase-js";
import { sessionClient, membershipIdentity, AccessError } from "./session.ts";
export function validateAuthEnvironment() {
  const mode = process.env.AUTH_MODE ?? "development";
  if (!["development", "supabase"].includes(mode))
    throw Error("Unknown AUTH_MODE");
  if (process.env.NODE_ENV === "production" && mode === "development")
    throw Error(
      "Production startup blocked: development authentication is enabled",
    );
  if (
    mode === "supabase" &&
    (!process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY)
  )
    throw Error("Supabase authentication requires URL and publishable key");
  return mode;
}
export async function authorize(
  request: Request,
  responseHeaders = new Headers(),
) {
  const mode = validateAuthEnvironment();
  if (mode === "development") {
    const host = request.headers.get("host")
      ? new URL(`http://${request.headers.get("host")}`).hostname
      : new URL(request.url).hostname;
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host))
      throw Error("Development identity only accepts localhost requests");
    return { org: "development-org", user: "local-developer", email: "" };
  }
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (.+)$/i)?.[1];
  const client = token
    ? createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_PUBLISHABLE_KEY!,
        {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false },
        },
      )
    : sessionClient(request, responseHeaders);
  const { data, error } = token
    ? await client.auth.getUser(token)
    : await client.auth.getUser();
  if (error || !data.user)
    throw new AccessError("Please sign in to RankFactory.");
  return membershipIdentity(client, data.user);
}
