import { validateAuthEnvironment } from "../../../../../../packages/repository/auth.ts";
import {
  sessionClient,
  assertSameOrigin,
  AccessError,
  withSessionHeaders,
  clearSessionCookies,
} from "../../../../../../packages/repository/session.ts";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  return withSessionHeaders(async (headers) => {
    try {
      assertSameOrigin(request);
      try {
        if (validateAuthEnvironment() === "supabase") {
          const client = sessionClient(request, headers);
          await client.auth.signOut({ scope: "local" });
        }
      } finally {
        clearSessionCookies(request, headers);
      }
      return Response.json({ ok: true });
    } catch (e) {
      return Response.json(
        {
          error:
            e instanceof AccessError
              ? e.message
              : "Sign-out failed. Please try again.",
        },
        { status: e instanceof AccessError ? e.status : 503 },
      );
    }
  });
}
