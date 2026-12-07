import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { defaultSite, generatePages } from "../packages/research/index.ts";
test("Supabase migration normalizes snapshots and enforces member isolation", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`,
    );
    await db.exec(
      await readFile(
        "supabase/migrations/20261207074556_rankfactory_local_mvp.sql",
        "utf8",
      ),
    );
    const u1 = "00000000-0000-4000-8000-000000000001",
      u2 = "00000000-0000-4000-8000-000000000002",
      o1 = "00000000-0000-4000-8000-000000000011",
      o2 = "00000000-0000-4000-8000-000000000012",
      domainId = "00000000-0000-4000-8000-000000000021",
      projectId = "00000000-0000-4000-8000-000000000031";
    await db.exec(
      `insert into auth.users values('${u1}'),('${u2}');insert into public.organizations values('${o1}','One'),('${o2}','Two');insert into public.memberships values('${o1}','${u1}'),('${o2}','${u2}');set role authenticated;set request.jwt.claim.sub='${u1}';`,
    );
    const domain = {
      id: domainId,
      hostname: "fence.example",
      createdAt: new Date().toISOString(),
    };
    await db.query(
      "insert into domains(id,organization_id,body) values($1,$2,$3)",
      [domainId, o1, JSON.stringify(domain)],
    );
    const site = defaultSite(domain.hostname);
    site.pages = generatePages(site);
    const project = {
      id: projectId,
      domainId,
      revision: 1,
      site,
      createdAt: domain.createdAt,
    };
    await db.query(
      "insert into projects(id,organization_id,body) values($1,$2,$3)",
      [projectId, o1, JSON.stringify(project)],
    );
    assert.equal((await db.query("select * from pages")).rows.length, 9);
    assert.equal(
      (await db.query("select * from research_sources")).rows.length,
      2,
    );
    assert.equal(
      (await db.query("select * from claim_sources")).rows.length,
      2,
    );
    assert.equal(
      (await db.query("select * from project_versions")).rows.length,
      1,
    );
    project.revision = 2;
    project.site.name = "Updated";
    await db.query("update projects set body=$1 where id=$2", [
      JSON.stringify(project),
      projectId,
    ]);
    assert.equal(
      (await db.query("select * from project_versions")).rows.length,
      2,
    );
    await assert.rejects(() =>
      db.query(
        "insert into domains(id,organization_id,body) values($1,$2,$3)",
        [
          crypto.randomUUID(),
          o2,
          JSON.stringify({ ...domain, id: crypto.randomUUID() }),
        ],
      ),
    );
    await assert.rejects(() =>
      db.exec(`insert into memberships values('${o1}','${u2}')`),
    );
    await db.exec(`set request.jwt.claim.sub='${u2}'`);
    for (const table of [
      "domains",
      "projects",
      "pages",
      "research_sources",
      "claims",
      "claim_sources",
      "page_sources",
      "project_versions",
    ])
      assert.equal(
        (await db.query(`select * from ${table}`)).rows.length,
        0,
        table,
      );
    await db.exec("reset role");
    const policies = await db.query<{
      tablename: string;
      rowsecurity: boolean;
    }>("select tablename,rowsecurity from pg_tables where schemaname='public'");
    assert.ok(policies.rows.every((t) => t.rowsecurity));
  } finally {
    await db.close();
  }
});
