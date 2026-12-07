// Local test double only: no production routes, credentials or external calls.
import { createServer } from "node:http";
const memberId = "00000000-0000-4000-8000-000000000001",
  outsiderId = "00000000-0000-4000-8000-000000000002";
const user = (id: string) => ({
  id,
  aud: "authenticated",
  role: "authenticated",
  email: id === memberId ? "operator@example.com" : "outside@example.com",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
});
const session = (id: string) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: [
      Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url"),
      Buffer.from(
        JSON.stringify({
          sub: id,
          exp,
          aud: "authenticated",
          role: "authenticated",
        }),
      ).toString("base64url"),
      "fixture-signature",
    ].join("."),
    refresh_token: `refresh-${id}`,
    expires_in: 3600,
    expires_at: exp,
    token_type: "bearer",
    user: user(id),
  };
};
const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  const url = new URL(req.url!, "http://fixture");
  let text = "";
  for await (const chunk of req) text += chunk;
  const input = text ? JSON.parse(text) : {};
  if (url.pathname === "/health") {
    res.end("{}");
    return;
  }
  if (url.pathname === "/auth/v1/token") {
    if (url.searchParams.get("grant_type") === "refresh_token") {
      res.end(
        JSON.stringify(
          session(
            String(input.refresh_token).includes(outsiderId)
              ? outsiderId
              : memberId,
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
        session(input.email === "operator@example.com" ? memberId : outsiderId),
      ),
    );
    return;
  }
  if (url.pathname === "/auth/v1/user") {
    try {
      const claims = JSON.parse(
        Buffer.from(
          String(req.headers.authorization).split(".")[1],
          "base64url",
        ).toString(),
      );
      if (!claims.sub || claims.exp < Date.now() / 1000) throw Error();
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
        url.search.includes(outsiderId)
          ? []
          : [{ organization_id: "00000000-0000-4000-8000-000000000010" }],
      ),
    );
    return;
  }
  if (url.pathname === "/auth/v1/logout") {
    res.end("{}");
    return;
  }
  res.statusCode = 404;
  res.end("{}");
});
server.listen(54329, "127.0.0.1");
for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, () => server.close());
