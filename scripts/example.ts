import { SQLiteRepository } from "../packages/repository/index.ts";
import { enqueue, runNext } from "../packages/workflows/index.ts";
const repo = new SQLiteRepository();
try {
  let domain = (await repo.list("domains")).find(
    (d) => d.hostname === "myrtlebeachfence.example",
  );
  if (!domain) domain = await repo.addDomain("myrtlebeachfence.example");
  let project = (await repo.list("projects")).find(
    (p) => p.domainId === domain.id,
  );
  if (!project) project = await repo.createProject(domain.id);
  project.site.researchReviewed = true;
  project.site.disclosuresAccepted = true;
  await repo.saveProject(project, project.revision);
  await enqueue(repo, project.id, "generate");
  while (await runNext(repo)) {}
  await enqueue(repo, project.id, "build");
  while (await runNext(repo)) {}
  const artifact = (await repo.list("artifacts"))
    .filter((a) => a.projectId === project.id)
    .at(-1);
  if (!artifact)
    throw Error(
      "Example build failed: " + JSON.stringify(await repo.list("jobs")),
    );
  console.log(
    JSON.stringify(
      {
        projectId: project.id,
        artifactId: artifact.id,
        preview: `http://127.0.0.1:3000/preview/${artifact.id}/`,
        directory: artifact.directory,
        findings: artifact.findings,
      },
      null,
      2,
    ),
  );
  console.log(
    "Review the preview and approve in the dashboard to enable download.",
  );
} finally {
  repo.close();
}
