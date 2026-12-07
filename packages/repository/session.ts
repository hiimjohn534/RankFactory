import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
} from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { requestOrigin } from "./origin.ts";

export class AccessError extends Error {
  constructor(
    message: string,
    public status = 401,
  ) {
    super(message);
  }
}
export function sessionClient(request: Request, responseHeaders: Headers) {
  const url = process.env.SUPABASE_URL!,
    key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  const secure = requestOrigin(request).startsWith("https:");
  return createServerClient(url, key, {
    cookieOptions: { httpOnly: true, secure, sameSite: "lax", path: "/" },
    cookies: {
      getAll: () =>
        parseCookieHeader(request.headers.get("cookie") ?? "").filter(
          (c): c is { name: string; value: string } =>
            typeof c.value === "string",
        ),
      setAll(cookies, cacheHeaders) {
        for (const cookie of cookies)
          responseHeaders.append(
            "Set-Cookie",
            serializeCookieHeader(cookie.name, cookie.value, {
              ...cookie.options,
              httpOnly: true,
              secure,
              sameSite: "lax",
              path: "/",
            }),
          );
        for (const [name, value] of Object.entries(cacheHeaders ?? {}))
          responseHeaders.set(name, value);
      },
    },
  });
}
export async function membershipIdentity(client: SupabaseClient, user: User) {
  const { data, error } = await client
    .from("memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .order("organization_id")
    .limit(1)
    .maybeSingle();
  if (error)
    throw new AccessError(
      "Unable to verify organization membership. Contact the administrator.",
      503,
    );
  if (!data)
    throw new AccessError(
      "This account has no RankFactory organization membership. Contact the administrator.",
      403,
    );
  return {
    org: data.organization_id as string,
    user: user.id,
    email: user.email ?? "",
  };
}
export function assertSameOrigin(request: Request) {
  const expected = requestOrigin(request);
  if (request.headers.get("origin") !== expected)
    throw new AccessError("Cross-origin request blocked", 403);
}
export function clearSessionCookies(request: Request, headers: Headers) {
  const secure = requestOrigin(request).startsWith("https:");
  const isAuth = (name: string) =>
    name.startsWith("sb-") || name === "rf-token";
  const names = new Set(
    parseCookieHeader(request.headers.get("cookie") ?? "")
      .map((c) => c.name)
      .filter(isAuth),
  );
  const previous = headers.getSetCookie();
  headers.delete("Set-Cookie");
  for (const cookie of previous) {
    const name = cookie.slice(0, cookie.indexOf("="));
    if (isAuth(name)) names.add(name);
    else headers.append("Set-Cookie", cookie);
  }
  for (const name of names)
    headers.append(
      "Set-Cookie",
      serializeCookieHeader(name, "", {
        path: "/",
        httpOnly: true,
        secure,
        sameSite: "lax",
        maxAge: 0,
      }),
    );
}
export async function withSessionHeaders(
  handler: (headers: Headers) => Promise<Response>,
) {
  const sessionHeaders = new Headers();
  const response = await handler(sessionHeaders);
  const headers = new Headers(response.headers);
  for (const [name, value] of sessionHeaders)
    if (name.toLowerCase() !== "set-cookie") headers.set(name, value);
  for (const cookie of sessionHeaders.getSetCookie())
    headers.append("Set-Cookie", cookie);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Pragma", "no-cache");
  headers.set("Expires", "0");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
