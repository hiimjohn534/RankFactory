"use client";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Globe2,
  Layers,
  Search,
  FileText,
  Blocks,
  ShieldCheck,
  History,
  Settings,
  ArrowUpRight,
  Plus,
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  Sprout,
} from "lucide-react";
import { Button } from "../../../packages/ui/button";
import SchedulePanel from "./schedule-panel";
import SignIn from "./sign-in";
import type { Domain, Project } from "../../../packages/repository/index";
import type {
  Artifact,
  Job,
  Site,
  Schedule,
} from "../../../packages/schemas/index";
import type { registry as modules } from "../../../packages/modules/index";
type View =
  | "Overview"
  | "Domains"
  | "Projects"
  | "Research"
  | "Content"
  | "Modules"
  | "Quality checks"
  | "Build history"
  | "Settings";
type Data = {
  domains: Domain[];
  projects: Project[];
  artifacts: Artifact[];
  jobs: Job[];
  schedules: Schedule[];
  registry: typeof modules;
  identity: { org: string; user: string; email?: string };
  settings: {
    authMode: string;
    providerMode: string;
    storage: string;
    livePublication: boolean;
  };
};
const navigation: [View, typeof Globe2][] = [
  ["Overview", LayoutDashboard],
  ["Domains", Globe2],
  ["Projects", Layers],
  ["Research", Search],
  ["Content", FileText],
  ["Modules", Blocks],
  ["Quality checks", ShieldCheck],
  ["Build history", History],
  ["Settings", Settings],
];
const steps = [
  "Research",
  "Modules",
  "Branding",
  "Sitemap",
  "Disclosures",
  "Generate",
  "Review",
];
function Badge({
  children,
  kind = "",
}: {
  children: React.ReactNode;
  kind?: string;
}) {
  return <span className={`badge ${kind}`}>{children}</span>;
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export default function Dashboard() {
  const [view, setView] = useState<View>("Overview"),
    [data, setData] = useState<Data>(),
    [selected, setSelected] = useState(""),
    [draft, setDraft] = useState<Site>(),
    [revision, setRevision] = useState(0),
    [dirty, setDirty] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [hostname, setHostname] = useState(""),
    [projectNiches, setProjectNiches] = useState<Record<string, Site["niche"]>>({}),
    [csv, setCsv] = useState("domain\n"),
    [importRows, setImportRows] = useState<Record<string, unknown>[]>([]),
    [manual, setManual] = useState(false),
    [replace, setReplace] = useState<string[]>([]),
    [history, setHistory] = useState<Project[]>([]);
  const project = data?.projects.find((p) => p.id === selected);
  const artifacts =
    data?.artifacts
      .filter((a) => a.projectId === selected)
      .slice()
      .reverse() ?? [];
  const latest = artifacts[0];
  useEffect(() => setManual(false), [latest?.id]);
  async function refresh() {
    const r = await fetch("/api/studio", { cache: "no-store" });
    const value = await r.json();
    if (!r.ok) {
      if (r.status === 401) {
        setData(undefined);
        setSelected("");
        setDraft(undefined);
        setDirty(false);
      }
      throw Error(value.error);
    }
    setData(value);
    setSelected((current) => current || value.projects[0]?.id || "");
    return value as Data;
  }
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    const interval = setInterval(
      () => refresh().catch((e) => setError(e.message)),
      2000,
    );
    return () => clearInterval(interval);
  }, []);
  useEffect(() => {
    if (project && !dirty) {
      setDraft(structuredClone(project.site));
      setRevision(project.revision);
    }
  }, [selected, project?.revision, dirty]);
  function choose(id: string) {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    setDirty(false);
    setSelected(id);
    setManual(false);
    setReplace([]);
  }
  function edit(changes: Partial<Site>) {
    setDraft((old) => (old ? { ...old, ...changes } : old));
    setDirty(true);
  }
  async function action(payload: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await r.json();
      if (!r.ok) throw Error(body.error);
      await refresh();
      return body.result;
    } catch (e) {
      setError((e as Error).message);
      throw e;
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!draft || !project) return;
    const p = await action({
      action: "save",
      projectId: project.id,
      revision,
      site: draft,
    });
    setRevision(p.revision);
    setDirty(false);
    setMessage("Configuration saved. Earlier approvals invalidated.");
  }
  async function job(
    type: "generate" | "build" | "simulate",
    input: Record<string, unknown> = {},
  ) {
    if (dirty) {
      setError("Save your changes before queuing a job.");
      return;
    }
    await action({ action: type, projectId: selected, input });
    setMessage(
      `${type === "simulate" ? "Simulation" : type === "build" ? "Build" : "Generation"} queued. The local worker will process it.`,
    );
  }
  function run(fn: () => Promise<unknown>) {
    void fn().catch(() => {});
  }
  async function signOut() {
    if (dirty && !window.confirm("Discard unsaved changes and sign out?"))
      return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/logout", { method: "POST" });
      const body = await r.json();
      if (!r.ok) throw Error(body.error);
      window.location.replace("/");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  const selectedHeader = (
    <select
      aria-label="Selected project"
      className="project-select"
      value={selected}
      onChange={(e) => choose(e.target.value)}
    >
      {data?.projects.map((p) => (
        <option key={p.id} value={p.id}>
          {p.site.name} · {p.site.domain}
        </option>
      ))}
    </select>
  );
  const noProject = (
    <div className="card empty">
      <Layers size={28} style={{ margin: "auto" }} />
      <h2>Create your first project</h2>
      <p>Add a domain, then start its website configuration.</p>
      <Button onClick={() => setView("Domains")}>
        Go to domains <ArrowRight size={15} />
      </Button>
    </div>
  );
  if (!data)
    return error ? (
      <SignIn
        message={error}
        onSuccess={async () => {
          await refresh();
          setError("");
        }}
      />
    ) : (
      <main className="login card">
        <p>Opening RankFactory…</p>
      </main>
    );
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          rank<b>factory</b>
          <span style={{ color: "#a8c78c" }}>↗</span>
        </div>
        <small>Independent sites, thoughtfully built.</small>
        <div className="side-label">WORKSPACE</div>
        <nav>
          {navigation.map(([name, Icon]) => (
            <button
              key={name}
              className={view === name ? "active" : ""}
              onClick={() => setView(name)}
            >
              <Icon size={17} />
              {name}
            </button>
          ))}
        </nav>
        <footer>
          <Badge>
            {data.settings.authMode === "development"
              ? "LOCAL WORKSPACE"
              : "PRIVATE WORKSPACE"}
          </Badge>
          <div style={{ marginTop: 12 }}>
            {data.settings.authMode === "development"
              ? "Single development organization"
              : "Organization access verified"}
            <br />
            Mock providers · No live publication
          </div>
        </footer>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div>
            Workspace <span className="muted"> / {view}</span>
          </div>
          <div>
            <small>
              {data.settings.authMode === "development"
                ? "Local studio"
                : data.identity.email || "Private studio"}
            </small>
            {data.settings.authMode === "supabase" && (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => run(signOut)}
              >
                Sign out
              </Button>
            )}
            <span className="avatar">
              {data.settings.authMode === "development"
                ? "JD"
                : data.identity.email?.slice(0, 2).toUpperCase() || "RF"}
            </span>
          </div>
        </header>
        <main className="content">
          <fieldset disabled={busy} className="studio-fields">
            <div className="heading">
              <div>
                <div className="eyebrow">
                  RANKFACTORY / {view === "Overview" ? "YOUR WORKSPACE" : view}
                </div>
                <h1>
                  {view === "Overview" ? "Build something useful." : view}
                </h1>
                <p style={{ marginBottom: 0 }}>
                  {view === "Overview"
                    ? "From an idea to an independent resource. One considered step at a time."
                    : "Research, configure and review your local website."}
                </p>
              </div>
              {view === "Overview" ? (
                <Button onClick={() => setView("Domains")}>
                  <Plus size={16} /> Add a domain
                </Button>
              ) : (
                !["Domains", "Settings"].includes(view) && selectedHeader
              )}
            </div>
            {error && (
              <div role="alert" className="notice error">
                {error}
              </div>
            )}
            {message && (
              <div role="status" className="notice success">
                {message}
              </div>
            )}
            {busy && (
              <p className="busy" role="status">
                Saving…
              </p>
            )}
            {view === "Overview" && (
              <>
                <div className="grid stats">
                  {[
                    ["Domains", data.domains.length, Globe2],
                    ["Active projects", data.projects.length, Layers],
                    [
                      "Ready for local export",
                      data.artifacts.filter((a) => a.approvedHash).length,
                      ShieldCheck,
                    ],
                    ["Builds created", data.artifacts.length, Blocks],
                  ].map(([label, count, Icon]) => {
                    const I = Icon as typeof Globe2;
                    return (
                      <div className="card" key={String(label)}>
                        <div className="stat-label">
                          {String(label)}
                          <I size={16} />
                        </div>
                        <div className="stat">
                          {String(count).padStart(2, "0")}
                        </div>
                        <span className="muted">
                          {label === "Ready for local export"
                            ? "Exact artifact approval required"
                            : "In this workspace"}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <section className="card hero">
                  <div>
                    <Badge>THE FIRST RESOURCE</Badge>
                    <h2>Help homeowners plan their next project.</h2>
                    <p>
                      Build a Myrtle Beach resource with practical guides,
                      transparent estimates and clear next steps. Fixture data
                      keeps the prototype honest.
                    </p>
                    <Button
                      onClick={() =>
                        setView(data.projects.length ? "Projects" : "Domains")
                      }
                    >
                      Continue building <ArrowRight size={15} />
                    </Button>
                  </div>
                  <div className="hero-art" aria-hidden="true">
                    <div className="mini-site">
                      <div className="mini-bar" style={{ width: "50%" }} />
                      <div className="mini-block">
                        <Sprout
                          size={40}
                          style={{ margin: 15, color: "#6b8b64" }}
                        />
                      </div>
                      <div className="mini-bar" />
                      <div className="mini-bar" style={{ width: "70%" }} />
                    </div>
                  </div>
                </section>
                <div className="split">
                  <section className="card">
                    <div
                      className="row"
                      style={{ justifyContent: "space-between" }}
                    >
                      <h2>Your projects</h2>
                      <a
                        href="#projects"
                        onClick={(e) => {
                          e.preventDefault();
                          setView("Projects");
                        }}
                      >
                        View all <ArrowUpRight size={13} />
                      </a>
                    </div>
                    {data.projects.length ? (
                      data.projects.map((p) => (
                        <div className="list-item row" key={p.id}>
                          <div className="number">
                            <Globe2 size={15} />
                          </div>
                          <div style={{ flex: 1 }}>
                            <strong>{p.site.name}</strong>
                            <p className="muted" style={{ margin: 3 }}>
                              {p.site.domain}
                            </p>
                          </div>
                          <Badge>
                            {p.site.pages.length
                              ? "Content generated"
                              : "Configuration"}
                          </Badge>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              choose(p.id);
                              setView("Projects");
                            }}
                          >
                            Open
                          </Button>
                        </div>
                      ))
                    ) : (
                      <div className="empty">
                        Your next useful website starts with a domain.
                      </div>
                    )}
                  </section>
                  <section className="card">
                    <h2>A deliberate workflow</h2>
                    {[
                      "Review evidence and assumptions",
                      "Choose modules and a clear identity",
                      "Generate, edit and validate",
                      "Approve an exact build and export",
                    ].map((s, i) => (
                      <div className="list-item row" key={s}>
                        <span className="number">{i + 1}</span>
                        <span>{s}</span>
                      </div>
                    ))}
                  </section>
                </div>
                <div className="notice">
                  Local prototype. Pricing is illustrative, local facts need
                  verification, and live publication is blocked.
                </div>
              </>
            )}
            {view === "Domains" && (
              <>
                <div className="split">
                  <section className="card">
                    <h2>Add a domain</h2>
                    <p>
                      Enter a hostname you want to plan a resource for. This
                      does not register or verify ownership.
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        run(async () => {
                          await action({ action: "domain", hostname });
                          setHostname("");
                          setMessage("Domain added locally.");
                        });
                      }}
                    >
                      <Field label="Domain hostname">
                        <input
                          required
                          placeholder="myrtlebeachepoxyflooring.com"
                          value={hostname}
                          onChange={(e) => setHostname(e.target.value)}
                        />
                      </Field>
                      <Button disabled={busy}>Add domain</Button>
                    </form>
                  </section>
                  <section className="card">
                    <h2>Import domains from CSV</h2>
                    <p>
                      One <code>domain</code> column. Duplicates and invalid
                      rows are reported individually.
                    </p>
                    <input
                      aria-label="CSV file"
                      type="file"
                      accept=".csv,text/csv"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setCsv(await f.text());
                      }}
                    />
                    <Field label="CSV contents">
                      <textarea
                        value={csv}
                        onChange={(e) => setCsv(e.target.value)}
                      />
                    </Field>
                    <Button
                      variant="outline"
                      onClick={() =>
                        run(async () =>
                          setImportRows(
                            await action({ action: "import", csv }),
                          ),
                        )
                      }
                    >
                      Import CSV
                    </Button>
                    {importRows.map((row, i) => (
                      <p className="mono" key={i}>
                        Row {String(row.row)} · {String(row.domain)} ·{" "}
                        {String(row.error ?? row.status)}
                      </p>
                    ))}
                  </section>
                </div>
                <section className="card section-gap">
                  <h2>Domain inventory</h2>
                  <div className="wrap-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Domain</th>
                          <th>Added</th>
                          <th>Website niche</th>
                          <th>Website</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.domains.map((d) => (
                          <tr key={d.id}>
                            <td>
                              <strong>{d.hostname}</strong>
                            </td>
                            <td>
                              {new Date(d.createdAt).toLocaleDateString()}
                            </td>
                            <td>
                              <select
                                aria-label={`Website niche for ${d.hostname}`}
                                disabled={busy}
                                value={projectNiches[d.id] ?? (d.hostname.includes("epoxy") ? "epoxy" : "fence")}
                                onChange={(e) => setProjectNiches((current) => ({ ...current, [d.id]: e.target.value as Site["niche"] }))}
                              >
                                <option value="fence">Fence planning</option>
                                <option value="epoxy">Garage floor coatings</option>
                              </select>
                            </td>
                            <td>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  run(async () => {
                                    const p = await action({
                                      action: "project",
                                      domainId: d.id,
                                      niche: projectNiches[d.id] ?? (d.hostname.includes("epoxy") ? "epoxy" : "fence"),
                                    });
                                    choose(p.id);
                                    setView("Projects");
                                  })
                                }
                              >
                                <Plus size={14} /> Create project
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!data.domains.length && (
                    <div className="empty">No domains added yet.</div>
                  )}
                </section>
              </>
            )}
            {view === "Projects" &&
              (!draft ? (
                noProject
              ) : (
                <>
                  <div className="row">
                    <Badge>HYBRID RESOURCE</Badge>
                    <Badge>{draft.niche === "epoxy" ? "Garage floor coatings" : "Fence planning"}</Badge>
                    <Badge kind="warning">Fixture / local only</Badge>
                    <span className="muted">
                      Revision {revision}
                      {dirty ? " · Unsaved changes" : ""}
                    </span>
                    <Button
                      size="sm"
                      disabled={busy || !dirty}
                      onClick={() => run(save)}
                    >
                      Save changes
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        run(async () =>
                          setHistory(
                            await action({
                              action: "history",
                              projectId: selected,
                            }),
                          ),
                        )
                      }
                    >
                      Version history
                    </Button>
                  </div>
                  <div className="steps">
                    {steps.map((s, i) => (
                      <button
                        key={s}
                        className={draft.wizardStep === i ? "selected" : ""}
                        onClick={() => edit({ wizardStep: i })}
                      >
                        {i + 1}. {s}
                      </button>
                    ))}
                  </div>
                  <section className="card">
                    <h2>{steps[draft.wizardStep]}</h2>
                    {draft.wizardStep === 0 && (
                      <>
                        <p>
                          Read the sources and explicit assumptions. Reviewing
                          fixture research does not verify the facts.
                        </p>
                        {draft.sources.map((s) => (
                          <div className="list-item" key={s.id}>
                            <Badge kind="warning">{s.status}</Badge>
                            <h3 style={{ marginTop: 12 }}>{s.title}</h3>
                            <p>{s.note}</p>
                            {s.url && <a href={s.url} target="_blank" rel="noreferrer">Read source</a>}
                          </div>
                        ))}
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={draft.researchReviewed}
                            onChange={(e) =>
                              edit({ researchReviewed: e.target.checked })
                            }
                          />
                          I reviewed the evidence statuses and assumptions.
                        </label>
                      </>
                    )}
                    {draft.wizardStep === 1 && (
                      <>
                        <p>
                          Select modules. Dependencies are added automatically
                          when you save. Core safety and disclosure modules must
                          remain for approval.
                        </p>
                        <ModulePicker data={data} site={draft} edit={edit} />
                      </>
                    )}
                    {draft.wizardStep === 2 && (
                      <>
                        <Field label="Website name">
                          <input
                            value={draft.name}
                            onChange={(e) => edit({ name: e.target.value })}
                          />
                        </Field>
                        <Field label="Location">
                          <input
                            value={draft.location}
                            onChange={(e) => edit({ location: e.target.value })}
                          />
                        </Field>
                        <Field label="Brand color">
                          <input
                            type="color"
                            value={draft.color}
                            onChange={(e) => edit({ color: e.target.value })}
                          />
                        </Field>
                        <Field label="Canonical site URL">
                          <input
                            type="url"
                            value={draft.canonical}
                            onChange={(e) =>
                              edit({ canonical: e.target.value })
                            }
                          />
                        </Field>
                      </>
                    )}
                    {draft.wizardStep === 3 && (
                      <>
                        <p>
                          Generation creates pages for the selected modules. The
                          exported site uses relative links and runs
                          independently.
                        </p>
                        {[
                          "/",
                          "/pricing/",
                          "/materials/",
                          "/permits/",
                          "/directory/",
                          "/calculators/",
                          "/quote/",
                          "/privacy/",
                          "/disclosure/",
                        ].map((s) => (
                          <div className="list-item mono" key={s}>
                            {s}
                          </div>
                        ))}
                        <p>Calculators included:</p>
                        {(["fence", "concrete", "stump", "epoxy"] as const).map((id) => (
                          <label className="check" key={id}>
                            <input
                              type="checkbox"
                              checked={draft.calculatorIds.includes(id)}
                              onChange={(e) =>
                                edit({
                                  calculatorIds: e.target.checked
                                    ? [...draft.calculatorIds, id]
                                    : draft.calculatorIds.filter(
                                        (x) => x !== id,
                                      ),
                                })
                              }
                            />
                            {id} calculator
                          </label>
                        ))}
                      </>
                    )}
                    {draft.wizardStep === 4 && (
                      <>
                        <div className="notice">
                          No verified contractors, regulations, market prices or
                          live referrals. Quote intake validates only in the
                          browser. Privacy text is a review framework.
                        </div>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={draft.disclosuresAccepted}
                            onChange={(e) =>
                              edit({ disclosuresAccepted: e.target.checked })
                            }
                          />
                          I accept the fixture disclosures and understand live
                          publication is blocked.
                        </label>
                      </>
                    )}
                    {draft.wizardStep === 5 && (
                      <>
                        <p>
                          Generate deterministic content from fixture research.
                          Manual edits are preserved unless you explicitly
                          select them below.
                        </p>
                        {draft.pages
                          .filter((p) => p.edited)
                          .map((p) => (
                            <label className="check" key={p.slug}>
                              <input
                                type="checkbox"
                                checked={replace.includes(p.slug)}
                                onChange={(e) =>
                                  setReplace(
                                    e.target.checked
                                      ? [...replace, p.slug]
                                      : replace.filter((x) => x !== p.slug),
                                  )
                                }
                              />
                              Replace my edited section: {p.title}
                            </label>
                          ))}
                        <Button
                          disabled={busy || dirty}
                          onClick={() =>
                            run(() =>
                              job("generate", { replaceEdited: replace }),
                            )
                          }
                        >
                          Generate content
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setView("Content")}
                        >
                          Edit pages
                        </Button>
                        <JobList
                          jobs={data.jobs.filter(
                            (j) => j.projectId === selected,
                          )}
                          action={action}
                          run={run}
                        />
                      </>
                    )}
                    {draft.wizardStep === 6 && (
                      <>
                        <p>
                          Build a snapshot, review QA and preview the generated
                          website before approving a local download.
                        </p>
                        <Button
                          disabled={busy || dirty || !draft.pages.length}
                          onClick={() => run(() => job("build"))}
                        >
                          Build & validate
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setView("Quality checks")}
                        >
                          Open quality checks
                        </Button>
                        <JobList
                          jobs={data.jobs.filter(
                            (j) => j.projectId === selected,
                          )}
                          action={action}
                          run={run}
                        />
                      </>
                    )}
                    <div className="row section-gap">
                      <Button
                        variant="outline"
                        disabled={draft.wizardStep === 0}
                        onClick={() =>
                          edit({ wizardStep: draft.wizardStep - 1 })
                        }
                      >
                        Back
                      </Button>
                      <Button
                        disabled={draft.wizardStep === 6}
                        onClick={() =>
                          edit({ wizardStep: draft.wizardStep + 1 })
                        }
                      >
                        Next step <ArrowRight size={14} />
                      </Button>
                    </div>
                  </section>
                  {history.length > 0 && (
                    <section className="card section-gap">
                      <h2>Saved revisions</h2>
                      {history.map((p) => (
                        <div className="list-item" key={p.revision}>
                          Revision {p.revision} · {p.site.pages.length} pages ·{" "}
                          {p.site.name}
                          <Button
                            size="sm"
                            variant="outline"
                            style={{ marginLeft: 15 }}
                            onClick={() => {
                              setDraft(structuredClone(p.site));
                              setDirty(true);
                              setMessage(
                                "Historical revision loaded as a draft. Save to create a new revision.",
                              );
                            }}
                          >
                            Load as draft
                          </Button>
                        </div>
                      ))}
                    </section>
                  )}
                </>
              ))}
            {view === "Research" &&
              (!draft ? (
                noProject
              ) : (
                <div className="split">
                  <section className="card">
                    <h2>Research evidence</h2>
                    {draft.sources.map((s) => (
                      <div className="list-item" key={s.id}>
                        <Badge kind="warning">{s.status}</Badge>
                        <h3 style={{ marginTop: 12 }}>{s.title}</h3>
                        <p>{s.note}</p>
                        {s.url && <a href={s.url} target="_blank" rel="noreferrer">Read source</a>}
                        <code>{s.id}</code>
                      </div>
                    ))}
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={draft.researchReviewed}
                        onChange={(e) =>
                          edit({ researchReviewed: e.target.checked })
                        }
                      />
                      I reviewed these sources and assumptions
                    </label>
                    <Button disabled={!dirty || busy} onClick={() => run(save)}>
                      Save review
                    </Button>
                  </section>
                  <section className="card">
                    <h2>Claims & assumptions</h2>
                    {draft.claims.map((c) => (
                      <div className="list-item" key={c.id}>
                        <Badge kind="warning">{c.status}</Badge>
                        <p>{c.text}</p>
                        <p className="mono">
                          Sources: {c.sourceIds.join(", ")}
                        </p>
                        <ul>
                          {c.assumptions.map((a) => (
                            <li key={a}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </section>
                </div>
              ))}
            {view === "Content" &&
              (!draft ? (
                noProject
              ) : (
                <>
                  <div className="row">
                    <Button
                      disabled={busy || dirty}
                      onClick={() => run(() => job("generate"))}
                    >
                      Generate / preserve edits
                    </Button>
                    <Button
                      variant="outline"
                      disabled={!dirty || busy}
                      onClick={() => run(save)}
                    >
                      Save content changes
                    </Button>
                    <Button
                      variant="outline"
                      disabled={dirty || !draft.pages.length || busy}
                      onClick={() => run(() => job("build"))}
                    >
                      Build & validate
                    </Button>
                    <span className="muted">
                      {dirty ? "Unsaved changes" : "All changes saved"}
                    </span>
                  </div>
                  {draft.pages.map((p, index) => (
                    <section className="card section-gap" key={p.slug}>
                      <div className="row">
                        <Badge>/{p.slug}</Badge>
                        {p.edited && (
                          <Badge kind="warning">Manual edit protected</Badge>
                        )}
                      </div>
                      <Field label="Page title">
                        <input
                          value={p.title}
                          onChange={(e) =>
                            edit({
                              pages: draft.pages.map((x, i) =>
                                i === index
                                  ? {
                                      ...x,
                                      title: e.target.value,
                                      edited: true,
                                    }
                                  : x,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label="Meta description">
                        <input
                          value={p.description}
                          onChange={(e) =>
                            edit({
                              pages: draft.pages.map((x, i) =>
                                i === index
                                  ? {
                                      ...x,
                                      description: e.target.value,
                                      edited: true,
                                    }
                                  : x,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label="Page content (plain text, safely escaped)">
                        <textarea
                          value={p.body}
                          onChange={(e) =>
                            edit({
                              pages: draft.pages.map((x, i) =>
                                i === index
                                  ? { ...x, body: e.target.value, edited: true }
                                  : x,
                              ),
                            })
                          }
                        />
                      </Field>
                      <p className="mono">
                        Source references:{" "}
                        {p.sourceIds.join(", ") || "Framework / disclosure"}
                      </p>
                    </section>
                  ))}
                  {!draft.pages.length && (
                    <div className="empty">
                      Generate content to start editing.
                    </div>
                  )}
                </>
              ))}
            {view === "Modules" &&
              (!draft ? (
                noProject
              ) : (
                <>
                  <div className="notice">
                    Dependencies resolve on save. Disabling required foundation
                    or disclosure modules blocks approval.
                  </div>
                  <ModulePicker data={data} site={draft} edit={edit} />
                  <Button
                    className="section-gap"
                    disabled={!dirty || busy}
                    onClick={() => run(save)}
                  >
                    Save modules
                  </Button>
                </>
              ))}
            {view === "Quality checks" &&
              (!project ? (
                noProject
              ) : !latest ? (
                <section className="card">
                  <h2>Build a site to run QA</h2>
                  <p>
                    Each immutable build receives automated findings and a
                    separate manual review checklist.
                  </p>
                  <Button
                    disabled={dirty || !project.site.pages.length}
                    onClick={() => run(() => job("build"))}
                  >
                    Build & validate
                  </Button>
                  <JobList
                    jobs={data.jobs.filter((j) => j.projectId === selected)}
                    action={action}
                    run={run}
                  />
                </section>
              ) : (
                <>
                  <div className="card">
                    <div
                      className="row"
                      style={{ justifyContent: "space-between" }}
                    >
                      <h2>Build review</h2>
                      <Badge
                        kind={
                          latest.revision !== project.revision ? "warning" : ""
                        }
                      >
                        {latest.revision !== project.revision
                          ? "Stale build"
                          : latest.approvedHash
                            ? "Approved for local export"
                            : "Awaiting approval"}
                      </Badge>
                    </div>
                    <p className="mono">SHA-256: {latest.hash}</p>
                    <p>
                      Revision {latest.revision} ·{" "}
                      {new Date(latest.createdAt).toLocaleString()} ·{" "}
                      {latest.snapshot.pages.length} pages
                    </p>
                    <div className="row">
                      <a
                        target="_blank"
                        rel="noreferrer"
                        href={`/preview/${latest.id}/`}
                      >
                        <ExternalLink size={14} /> Open protected preview
                      </a>
                      <Button
                        variant="outline"
                        disabled={busy || dirty}
                        onClick={() => run(() => job("build"))}
                      >
                        Rebuild & validate
                      </Button>
                    </div>
                    {latest.findings.map((f, i) => (
                      <div className={`finding ${f.severity}`} key={i}>
                        <Badge kind={f.severity}>{f.severity}</Badge>{" "}
                        <strong>{f.code}</strong>
                        <p>{f.message}</p>
                        <span className="muted">
                          {f.automated
                            ? "Automated finding"
                            : "Manual review required"}{" "}
                          · {f.scope}
                        </span>
                      </div>
                    ))}
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={manual}
                        onChange={(e) => setManual(e.target.checked)}
                      />
                      I reviewed this exact preview, keyboard/mobile behavior,
                      printed results, disclosures and evidence statuses for a
                      local demonstration export.
                    </label>
                    <div className="row">
                      <Button
                        disabled={
                          busy ||
                          dirty ||
                          !manual ||
                          latest.revision !== project.revision ||
                          latest.findings.some((f) => f.severity === "critical")
                        }
                        onClick={() =>
                          run(async () => {
                            await action({
                              action: "approve",
                              id: latest.id,
                              manualReviewed: manual,
                            });
                            setMessage(
                              "Exact artifact approved for local export. Live publication remains blocked.",
                            );
                          })
                        }
                      >
                        <Check size={14} /> Approve local export
                      </Button>
                      {latest.approvedHash &&
                        latest.revision === project.revision && (
                          <a href={`/export/${latest.id}`}>
                            <Download size={14} /> Download website ZIP
                          </a>
                        )}
                      <Button
                        variant="outline"
                        disabled={!latest.approvedHash || dirty}
                        onClick={() =>
                          run(() => job("simulate", { artifactId: latest.id }))
                        }
                      >
                        Simulate deployment
                      </Button>
                    </div>
                    <div className="notice">
                      Live deployment blocked: fixture pricing, unverified local
                      facts, and production legal review. Simulation makes zero
                      infrastructure changes.
                    </div>
                  </div>
                </>
              ))}
            {view === "Content" && project && (
              <SchedulePanel
                key={selected}
                projectId={selected}
                schedule={data.schedules.find((s) => s.projectId === selected)}
                onSave={(s) => action({ action: "schedule", schedule: s })}
              />
            )}
            {view === "Build history" && (
              <>
                <section className="card">
                  <h2>Persistent workflow jobs</h2>
                  <JobList
                    jobs={data.jobs.filter(
                      (j) => !selected || j.projectId === selected,
                    )}
                    action={action}
                    run={run}
                  />
                </section>
                <section className="card section-gap">
                  <h2>Immutable build artifacts</h2>
                  {artifacts.map((a) => (
                    <div className="list-item" key={a.id}>
                      <Badge>
                        {a.approvedHash ? "Approved" : "Review required"}
                      </Badge>
                      <p>
                        Revision {a.revision} ·{" "}
                        {new Date(a.createdAt).toLocaleString()}
                      </p>
                      <p className="mono">{a.hash}</p>
                      <a
                        href={`/preview/${a.id}/`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Preview
                      </a>
                      {a.approvedHash && (
                        <a style={{ marginLeft: 20 }} href={`/export/${a.id}`}>
                          Download ZIP
                        </a>
                      )}
                    </div>
                  ))}
                  {!artifacts.length && <p>No builds yet.</p>}
                </section>
              </>
            )}
            {view === "Settings" && (
              <div className="grid">
                <section className="card">
                  <h2>Local operation</h2>
                  <p>
                    Storage: {data.settings.storage}
                    <br />
                    Identity: {data.settings.authMode}
                    <br />
                    Organization: {data.identity.org}
                  </p>
                  <Badge>Development organization</Badge>
                </section>
                <section className="card">
                  <h2>Provider boundaries</h2>
                  <p>
                    AI, keywords, hosting, analytics and notifications:{" "}
                    <strong>{data.settings.providerMode}</strong>
                  </p>
                  <p>
                    No live fallback, credentials or paid requests. Actual
                    provider cost: USD 0.
                  </p>
                </section>
                <section className="card">
                  <h2>Publication safeguards</h2>
                  <Badge kind="warning">Live publication blocked</Badge>
                  <p>
                    Development authentication cannot start in production.
                    Fixture exports retain noindex and demonstration
                    disclosures. Quote intake sends nothing.
                  </p>
                </section>
              </div>
            )}
          </fieldset>
        </main>
      </div>
    </div>
  );
}
function ModulePicker({
  data,
  site,
  edit,
}: {
  data: Data;
  site: Site;
  edit: (s: Partial<Site>) => void;
}) {
  return (
    <div className="grid">
      {data.registry.map((m) => (
        <section className="card module-card" key={m.id}>
          <label className="check">
            <input
              type="checkbox"
              checked={site.modules.includes(m.id)}
              onChange={(e) =>
                edit({
                  modules: e.target.checked
                    ? [...site.modules, m.id]
                    : site.modules.filter((x) => x !== m.id),
                })
              }
            />
            {m.label}
          </label>
          <p>Depends on: {m.dependencies.join(", ") || "None"}</p>
          <p>{m.disclosures.join(". ") || "Core presentation module."}</p>
          <p className="muted">{m.maintenance}</p>
        </section>
      ))}
    </div>
  );
}
function JobList({
  jobs,
  action,
  run,
}: {
  jobs: Job[];
  action: (p: Record<string, unknown>) => Promise<any>;
  run: (fn: () => Promise<unknown>) => void;
}) {
  return (
    <div>
      {jobs
        .slice()
        .reverse()
        .map((j) => (
          <details className="list-item" key={j.id}>
            <summary>
              <Badge kind={j.state}>{j.state}</Badge> {j.type} · {j.phase} ·
              attempt {j.attempt}/{j.maxAttempts}
            </summary>
            <p>
              Timeout {j.timeoutMs / 1000}s · Actual cost {j.cost.amount}{" "}
              {j.cost.currency}
            </p>
            <pre className="mono">{j.logs.join("\n")}</pre>
            <pre className="mono">{JSON.stringify(j.output, null, 2)}</pre>
            {["queued", "running"].includes(j.state) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  run(() => action({ action: "cancel", id: j.id }))
                }
              >
                Cancel job
              </Button>
            )}
            {j.state === "failed" && j.attempt < j.maxAttempts && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => run(() => action({ action: "retry", id: j.id }))}
              >
                Retry job
              </Button>
            )}
          </details>
        ))}
      {!jobs.length && <p className="muted">No workflow jobs yet.</p>}
    </div>
  );
}
