import { withSessionHeaders } from "../../../../../packages/repository/session.ts";
import { SQLiteRepository } from "../../../../../packages/repository/index.ts";
import { authorize } from "../../../../../packages/repository/auth.ts";
import { approvedArtifact } from "../../../../../packages/workflows/index.ts";
import { readTree } from "../../../../../packages/exporter/index.ts";
import { zipSync, strToU8 } from "fflate";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function serve(
  sessionHeaders: Headers,
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  let repo: SQLiteRepository | undefined;
  try {
    const identity = await authorize(request, sessionHeaders);
    repo = new SQLiteRepository(identity.org);
    const { id } = await context.params;
    const a = await approvedArtifact(repo, id);
    const zip = zipSync(
      Object.fromEntries(
        Object.entries(await readTree(a.directory)).map(([k, v]) => [
          k,
          strToU8(v),
        ]),
      ),
    );
    return new Response(Buffer.from(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${a.snapshot.domain}-website.zip"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 403 });
  } finally {
    repo?.close();
  }
}

export async function GET(
  request: Request,
  context: Parameters<typeof serve>[2],
) {
  return withSessionHeaders((h) => serve(h, request, context));
}
