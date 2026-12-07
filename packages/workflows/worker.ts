import { SQLiteRepository } from "../repository/index.ts";
import { recover, runNext } from "./index.ts";
import { dispatchDueSchedules } from "./schedules.ts";

// One process owns the database lock. Iterate every stored organization rather
// than assuming the development identity; each repository remains scoped.
export async function recoverOrganizations(catalog: SQLiteRepository) {
  for (const org of catalog.organizations()) {
    const repo = new SQLiteRepository(org, catalog.filename);
    try {
      await recover(repo);
    } finally {
      repo.close();
    }
  }
}
export async function runWorkerTick(catalog: SQLiteRepository) {
  for (const org of catalog.organizations()) {
    const repo = new SQLiteRepository(org, catalog.filename);
    try {
      await dispatchDueSchedules(repo);
      await runNext(repo);
    } finally {
      repo.close();
    }
  }
}
