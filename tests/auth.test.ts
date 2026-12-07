import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { POST as login } from "../apps/dashboard/app/api/auth/login/route.ts";
import { POST as logout } from "../apps/dashboard/app/api/auth/logout/route.ts";
import { authorize } from "../packages/repository/auth.ts";
import {
  sessionClient,
  withSessionHeaders,
} from "../packages/repository/session.ts";
import { LoginLimiter } from "../packages/repository/login-limit.ts";
import { configuredOrigin } from "../packages/repository/origin.ts";
const memberId = "00000000-0000-4000-8000-000000000001",
  outsideId = "00000000-0000-4000-8000-000000000002";
const user = (id = memberId) => ({
  id,
  aud: "authenticated",
  role: "authenticated",
  email: id === memberId ? "operator@example.com" : "outside@example.com",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
});
const jwt = (id: string, expires: number) =>
  [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    ),
    Buffer.from(
      JSON.stringify({
        sub: id,
        aud: "authenticated",
        exp: expires,
        iat: Math.floor(Date.now() / 1000) - 10,
        role: "authenticated",
      }),
    ).toString("base64url"),
    "fixture-signature",
  ].join(".");
const session = (
  id = memberId,
  expires = Math.floor(Date.now() / 1000) + 3600,
) => ({
  access_token: jwt(id, expires),
  refresh_token: `refresh-${id}`,
  expires_in: 3600,
  expires_at: expires,
  token_type: "bearer",
  user: user(id),
});
function cookieHeader(response: Response) {
  return response.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}
test("password login, verified membership, HttpOnly cookies, automatic refresh and local logout", async () => {
  let refreshes = 0,
    revocations = 0;
  const server = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    const url = new URL(req.url!, "http://fixture");
    let chunks = "";
    for await (const chunk of req) chunks += chunk;
    const input = chunks ? JSON.parse(chunks) : {};
    if (url.pathname === "/auth/v1/token") {
      if (url.searchParams.get("grant_type") === "refresh_token") {
        refreshes++;
        res.end(
          JSON.stringify(
            session(
              input.refresh_token.includes(outsideId) ? outsideId : memberId,
            ),
          ),
        );
        return;
      }
      if (input.password !== "correct-test-password") {
        res.statusCode = 400;
        res.end(
          JSON.stringify({
            code: "invalid_credentials",
            message: "Invalid login credentials",
          }),
        );
        return;
      }
      res.end(
        JSON.stringify(
          session(input.email === "outside@example.com" ? outsideId : memberId),
        ),
      );
      return;
    }
    if (url.pathname === "/auth/v1/user") {
      const token = String(req.headers.authorization).replace("Bearer ", "");
      try {
        const claims = JSON.parse(
          Buffer.from(token.split(".")[1], "base64url").toString(),
        );
        if (claims.exp < Date.now() / 1000) throw Error();
        res.end(JSON.stringify(user(claims.sub)));
      } catch {
        res.statusCode = 401;
        res.end(JSON.stringify({ message: "invalid JWT", code: "bad_jwt" }));
      }
      return;
    }
    if (url.pathname === "/rest/v1/memberships") {
      res.end(
        JSON.stringify(
          url.search.includes(outsideId)
            ? []
            : [{ organization_id: "00000000-0000-4000-8000-000000000010" }],
        ),
      );
      return;
    }
    if (url.pathname === "/auth/v1/logout") {
      revocations++;
      res.end("{}");
      return;
    }
    res.statusCode = 404;
    res.end("{}");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as { port: number }).port;
  const old = {
    AUTH_MODE: process.env.AUTH_MODE,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    APP_ORIGIN: process.env.APP_ORIGIN,
  };
  Object.assign(process.env, {
    AUTH_MODE: "supabase",
    SUPABASE_URL: `http://127.0.0.1:${port}`,
    SUPABASE_PUBLISHABLE_KEY: "fixture-publishable-key",
    APP_ORIGIN: "https://studio.example",
  });
  const request = (
    body: unknown,
    origin = "https://studio.example",
    cookie = "",
  ) =>
    new Request("https://studio.example/api/auth/login", {
      method: "POST",
      headers: { origin, "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    });
  try {
    const wrong = await login(
      request({ email: "operator@example.com", password: "wrong" }),
    );
    assert.equal(wrong.status, 401);
    assert.doesNotMatch(await wrong.text(), /refresh_token|access_token/);
    assert.equal(
      (
        await login(
          request(
            {
              email: "operator@example.com",
              password: "correct-test-password",
            },
            "https://evil.example",
          ),
        )
      ).status,
      403,
    );
    const outsider = await login(
      request({
        email: "outside@example.com",
        password: "correct-test-password",
      }),
    );
    assert.equal(outsider.status, 403);
    assert.ok(
      outsider.headers.getSetCookie().some((c) => c.includes("Max-Age=0")),
    );
    const signedIn = await login(
      request({
        email: "operator@example.com",
        password: "correct-test-password",
      }),
    );
    assert.equal(signedIn.status, 200, await signedIn.clone().text());
    assert.deepEqual(await signedIn.json(), { ok: true });
    assert.equal(signedIn.headers.get("cache-control"), "private, no-store");
    const cookies = signedIn.headers.getSetCookie();
    assert.ok(cookies.length);
    for (const c of cookies) {
      assert.match(c, /HttpOnly/);
      assert.match(c, /Secure/);
      assert.match(c, /SameSite=Lax/i);
    }
    const headers = new Headers();
    const identity = await authorize(
      new Request("https://studio.example/api/studio", {
        headers: { cookie: cookieHeader(signedIn) },
      }),
      headers,
    );
    assert.equal(identity.user, memberId);
    assert.equal(identity.email, "operator@example.com");
    await assert.rejects(() =>
      authorize(
        new Request("https://studio.example/api/studio", {
          headers: { cookie: "rf-token=forged-old-token" },
        }),
      ),
    );
    const expired = session(memberId, Math.floor(Date.now() / 1000) - 120);
    const serialized =
      "base64-" + Buffer.from(JSON.stringify(expired)).toString("base64url");
    const expiredRequest = new Request("https://studio.example/api/studio", {
      headers: { cookie: `sb-127-auth-token=${serialized}` },
    });
    const refreshed = await withSessionHeaders(async (headers) => {
      const identity = await authorize(expiredRequest, headers);
      return Response.json({ org: identity.org });
    });
    assert.equal(refreshed.status, 200);
    assert.ok(refreshes > 0);
    assert.ok(refreshed.headers.getSetCookie().length);
    assert.equal(refreshed.headers.get("cache-control"), "private, no-store");
    const signedOut = await logout(
      request({}, "https://studio.example", cookieHeader(signedIn)),
    );
    assert.equal(signedOut.status, 200);
    assert.ok(revocations >= 2);
    assert.ok(
      signedOut.headers.getSetCookie().some((c) => c.includes("Max-Age=0")),
    );
    await assert.rejects(() =>
      authorize(new Request("https://studio.example/api/studio")),
    );
  } finally {
    for (const [k, v] of Object.entries(old)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await new Promise<void>((r) => server.close(() => r()));
  }
});
test("login attempt guard is bounded, normalizes email and expires", () => {
  const limiter = new LoginLimiter();
  for (let i = 0; i < 10; i++)
    assert.equal(limiter.check("Operator@Example.com", 1000), true);
  assert.equal(limiter.check("operator@example.com", 1001), false);
  assert.equal(limiter.check("operator@example.com", 601001), true);
});
test("Render assigned origin replaces placeholders and preserves explicit custom domains", () => {
  const env = {
    NODE_ENV: "production",
    APP_ORIGIN: "https://rankfactory.invalid",
    RENDER_EXTERNAL_URL: "https://rankfactory-123.onrender.com",
  };
  assert.equal(configuredOrigin(env), "https://rankfactory-123.onrender.com");
  assert.equal(
    configuredOrigin({ ...env, APP_ORIGIN: "https://studio.my-domain.com" }),
    "https://studio.my-domain.com",
  );
  assert.equal(
    configuredOrigin({ ...env, APP_ORIGIN: undefined }),
    "https://rankfactory-123.onrender.com",
  );
  assert.equal(
    configuredOrigin({ ...env, RENDER_EXTERNAL_URL: undefined }),
    undefined,
  );
  for (const bad of [
    "https://studio.my-domain.com/",
    "https://studio.my-domain.com/path",
    "https://u:p@studio.my-domain.com",
    "http://studio.my-domain.com",
    "javascript:alert(1)",
  ])
    assert.throws(() => configuredOrigin({ ...env, APP_ORIGIN: bad }));
});
