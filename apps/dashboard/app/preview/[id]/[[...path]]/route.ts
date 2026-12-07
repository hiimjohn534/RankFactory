import { withSessionHeaders } from "../../../../../../packages/repository/session.ts";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { SQLiteRepository } from "../../../../../../packages/repository/index.ts";
import { authorize } from "../../../../../../packages/repository/auth.ts";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function serve(
  sessionHeaders: Headers,
  request: Request,
  context: { params: Promise<{ id: string; path?: string[] }> },
) {
  let repo: SQLiteRepository | undefined;
  try {
    const identity = await authorize(request, sessionHeaders);
    repo = new SQLiteRepository(identity.org);
    const params = await context.params;
    const artifact = await repo.get("artifacts", params.id);
    const parts = params.path ?? [];
    if (parts.some((p) => !p || p === ".." || p === "." || /[\\/\0]/.test(p)))
      throw Error("Invalid path");
    let relative = parts.join("/");
    if (!relative || !path.extname(relative))
      relative += (relative ? "/" : "") + "index.html";
    const target = path.resolve(artifact.directory, relative);
    if (!target.startsWith(path.resolve(artifact.directory) + path.sep))
      throw Error("Invalid path");
    const bytes = await readFile(target);
    const type: Record<string, string> = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript",
      ".css": "text/css",
      ".json": "application/json",
      ".xml": "application/xml",
      ".txt": "text/plain",
    };
    return new Response(bytes, {
      headers: {
        "Content-Type":
          type[path.extname(target)] ?? "application/octet-stream",
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; form-action 'none'; frame-ancestors 'self'; base-uri 'none'",
      },
    });
  } catch {
    return new Response("Preview unavailable", { status: 404 });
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
