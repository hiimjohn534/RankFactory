import { z } from "zod";
import { validateAuthEnvironment } from "../../../../../../packages/repository/auth.ts";
import {
  sessionClient,
  membershipIdentity,
  assertSameOrigin,
  AccessError,
  withSessionHeaders,
  clearSessionCookies,
} from "../../../../../../packages/repository/session.ts";
import { loginLimiter } from "../../../../../../packages/repository/login-limit.ts";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const credentials = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(1024),
  })
  .strict();
export async function POST(request: Request) {
  return withSessionHeaders(async (headers) => {
    try {
      assertSameOrigin(request);
      if (validateAuthEnvironment() !== "supabase")
        throw new AccessError(
          "Use the local development identity in this environment.",
          400,
        );
      const text = await request.text();
      if (text.length > 4096) throw new AccessError("Request too large", 413);
      const { email, password } = credentials.parse(JSON.parse(text));
      if (!loginLimiter.check(email))
        throw new AccessError(
          "Too many sign-in attempts. Please wait ten minutes.",
          429,
        );
      const client = sessionClient(request, headers);
      const { data, error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.user)
        throw new AccessError(
          "Unable to sign in. Check your email and password.",
        );
      try {
        await membershipIdentity(client, data.user);
      } catch (e) {
        try {
          await client.auth.signOut({ scope: "local" });
        } finally {
          clearSessionCookies(request, headers);
        }
        throw e;
      }
      return Response.json({ ok: true });
    } catch (e) {
      return Response.json(
        {
          error:
            e instanceof AccessError
              ? e.message
              : e instanceof z.ZodError
                ? "Enter a valid email and password."
                : "Sign-in is temporarily unavailable. Please try again.",
        },
        {
          status:
            e instanceof AccessError
              ? e.status
              : e instanceof z.ZodError
                ? 400
                : 503,
        },
      );
    }
  });
}
