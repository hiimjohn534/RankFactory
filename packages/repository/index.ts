import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { parse } from "csv-parse/sync";
import {
  domainSchema,
  siteSchema,
  nicheSchema,
  type Site,
  type Artifact,
  type Job,
  type Schedule,
} from "../schemas/index.ts";
import { defaultSite } from "../research/index.ts";
export type Domain = { id: string; hostname: string; createdAt: string };
export type Project = {
  id: string;
  domainId: string;
  revision: number;
  site: Site;
  createdAt: string;
};
export interface Entities {
  domains: Domain;
  projects: Project;
  jobs: Job;
  artifacts: Artifact;
  schedules: Schedule;
}
export type Table = keyof Entities;
export interface Repository {
  list<K extends Table>(table: K): Promise<Entities[K][]>;
  get<K extends Table>(table: K, id: string): Promise<Entities[K]>;
  put<K extends Table>(table: K, value: Entities[K]): Promise<void>;
}
export const dataRoot = () =>
  path.resolve(
    process.env.RANKFACTORY_DATA ?? path.join(process.cwd(), "data"),
  );
export class SQLiteRepository implements Repository {
  db: DatabaseSync;
  constructor(
    public org = "development-org",
    public filename = path.join(dataRoot(), "rankfactory.sqlite"),
  ) {
    mkdirSync(path.dirname(filename), { recursive: true });
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS records(org TEXT NOT NULL, entity TEXT NOT NULL,id TEXT NOT NULL,body TEXT NOT NULL, PRIMARY KEY(org,entity,id));
 CREATE TABLE IF NOT EXISTS project_versions(org TEXT NOT NULL,project_id TEXT NOT NULL,revision INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(org,project_id,revision));
 CREATE UNIQUE INDEX IF NOT EXISTS domain_unique ON records(org,json_extract(body,'$.hostname')) WHERE entity='domains';
 CREATE UNIQUE INDEX IF NOT EXISTS job_idempotency ON records(org,json_extract(body,'$.idempotencyKey')) WHERE entity='jobs';`);
    this.db.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS schedule_project ON records(org,json_extract(body,'$.projectId')) WHERE entity='schedules'",
    );
  }
  async list<K extends Table>(table: K): Promise<Entities[K][]> {
    return this.db
      .prepare(
        "SELECT body FROM records WHERE org=? AND entity=? ORDER BY rowid",
      )
      .all(this.org, table)
      .map((row) => JSON.parse(String(row.body)));
  }
  organizations(): string[] {
    return this.db
      .prepare("SELECT DISTINCT org FROM records ORDER BY org")
      .all()
      .map((r) => String(r.org));
  }
  async get<K extends Table>(table: K, id: string): Promise<Entities[K]> {
    const row = this.db
      .prepare("SELECT body FROM records WHERE org=? AND entity=? AND id=?")
      .get(this.org, table, id);
    if (!row) throw Error("Record not found");
    return JSON.parse(String(row.body));
  }
  async put<K extends Table>(table: K, value: Entities[K]): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO records(org,entity,id,body) VALUES(?,?,?,?) ON CONFLICT(org,entity,id) DO UPDATE SET body=excluded.body",
      )
      .run(this.org, table, value.id, JSON.stringify(value));
  }
  async history(id: string) {
    return this.db
      .prepare(
        "SELECT body FROM project_versions WHERE org=? AND project_id=? ORDER BY revision DESC",
      )
      .all(this.org, id)
      .map((r) => JSON.parse(String(r.body)) as Project);
  }
  async saveProject(project: Project, expectedRevision: number) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const old = await this.get("projects", project.id);
      if (old.revision !== expectedRevision)
        throw Error("Project changed; reload before saving");
      project.site = siteSchema.parse(project.site);
      project.revision = expectedRevision + 1;
      await this.put("projects", project);
      this.db
        .prepare("INSERT INTO project_versions VALUES(?,?,?,?)")
        .run(this.org, project.id, project.revision, JSON.stringify(project));
      for (const a of await this.list("artifacts"))
        if (a.projectId === project.id && a.approvedHash) {
          a.approvedHash = null;
          await this.put("artifacts", a);
        }
      this.db.exec("COMMIT");
      return project;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  async addDomain(hostname: string) {
    const result = domainSchema.safeParse(hostname);
    if (!result.success)
      throw Error(result.error.issues.map((i) => i.message).join("; "));
    const parsed = result.data;
    if ((await this.list("domains")).some((d) => d.hostname === parsed))
      throw Error("Duplicate domain");
    const d = {
      id: randomUUID(),
      hostname: parsed,
      createdAt: new Date().toISOString(),
    };
    await this.put("domains", d);
    return d;
  }
  async createProject(domainId: string, niche: Site["niche"] = "fence") {
    const domain = await this.get("domains", domainId);
    const p: Project = {
      id: randomUUID(),
      domainId,
      revision: 1,
      site: defaultSite(domain.hostname, nicheSchema.parse(niche)),
      createdAt: new Date().toISOString(),
    };
    await this.put("projects", p);
    this.db
      .prepare("INSERT INTO project_versions VALUES(?,?,?,?)")
      .run(this.org, p.id, 1, JSON.stringify(p));
    return p;
  }
  async importDomains(csv: string) {
    if (csv.length > 1_000_000) throw Error("CSV exceeds 1 MB");
    let rows: string[][];
    try {
      rows = parse(csv, {
        skip_empty_lines: true,
        bom: true,
        relax_column_count: true,
      });
    } catch {
      throw Error("Invalid CSV syntax");
    }
    if (
      !rows.length ||
      rows[0].length !== 1 ||
      rows[0][0].trim().toLowerCase() !== "domain"
    )
      throw Error("CSV requires one column named domain");
    const results = [];
    for (let i = 1; i < rows.length; i++) {
      try {
        if (rows[i].length !== 1) throw Error("Expected one column");
        const domain = await this.addDomain(rows[i][0]);
        results.push({
          row: i + 1,
          domain: domain.hostname,
          status: "created",
        });
      } catch (e) {
        results.push({
          row: i + 1,
          domain: rows[i][0],
          status: "error",
          error: (e as Error).message,
        });
      }
    }
    return results;
  }
  close() {
    this.db.close();
  }
}
