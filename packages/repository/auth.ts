import { createClient } from "@supabase/supabase-js";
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
export async function authorize(request: Request) {
  const mode = validateAuthEnvironment();
  if (mode === "development") {
    const host = request.headers.get("host")
      ? new URL(`http://${request.headers.get("host")}`).hostname
      : new URL(request.url).hostname;
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host))
      throw Error("Development identity only accepts localhost requests");
    return { org: "development-org", user: "local-developer" };
  }
  const token =
    request.headers.get("authorization")?.replace(/^Bearer /, "") ??
    request.headers
      .get("cookie")
      ?.split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith("rf-token="))
      ?.slice(9);
  if (!token) throw Error("Authentication required");
  const client = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    },
  );
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw Error("Authentication required");
  const { data: member, error: membershipError } = await client
    .from("memberships")
    .select("organization_id")
    .eq("user_id", data.user.id)
    .limit(1)
    .single();
  if (membershipError || !member)
    throw Error("Organization membership required");
  return { org: member.organization_id as string, user: data.user.id };
}
