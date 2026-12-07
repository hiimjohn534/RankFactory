"use client";
import { useEffect, useState } from "react";
import type { Schedule } from "../../../packages/schemas/index";
import { Button } from "../../../packages/ui/button";
const localDate = (ms: number) => {
  const d = new Date(ms);
  return new Date(ms - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
export default function SchedulePanel({
  projectId,
  schedule,
  onSave,
}: {
  projectId: string;
  schedule?: Schedule;
  onSave: (s: Schedule) => Promise<unknown>;
}) {
  const [enabled, setEnabled] = useState(schedule?.enabled ?? false),
    [hours, setHours] = useState<24 | 168>(schedule?.intervalHours ?? 168),
    [next, setNext] = useState(
      localDate(schedule?.nextRunAt ?? Date.now() + 86400000),
    ),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (schedule && !dirty) {
      setEnabled(schedule.enabled);
      setHours(schedule.intervalHours);
      setNext(localDate(schedule.nextRunAt));
    }
  }, [schedule?.nextRunAt, schedule?.enabled, schedule?.intervalHours, dirty]);
  return (
    <section className="card section-gap">
      <h2>Scheduled draft refresh</h2>
      <p>
        Refresh existing generated pages daily or weekly. Manual edits stay
        protected. Each result needs review; this schedule does not build,
        approve, publish, or create new articles. Mock mode produces fixture
        drafts.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          void onSave({
            version: 1,
            id: schedule?.id ?? crypto.randomUUID(),
            projectId,
            enabled,
            intervalHours: hours,
            nextRunAt: new Date(next).getTime(),
            lastEnqueuedAt: schedule?.lastEnqueuedAt ?? null,
            reviewMode: "draft",
          })
            .then(() => setDirty(false))
            .catch((e) => setError(e.message));
        }}
      >
        <label className="check">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              setEnabled(e.target.checked);
              setDirty(true);
            }}
          />
          Enable scheduled draft refresh
        </label>
        <label className="field">
          <span>Refresh cadence</span>
          <select
            value={hours}
            onChange={(e) => {
              setHours(Number(e.target.value) as 24 | 168);
              setDirty(true);
            }}
          >
            <option value={24}>Daily</option>
            <option value={168}>Weekly</option>
          </select>
        </label>
        <label className="field">
          <span>Next refresh (your browser's local time)</span>
          <input
            type="datetime-local"
            required
            value={next}
            onChange={(e) => {
              setNext(e.target.value);
              setDirty(true);
            }}
          />
        </label>
        <Button variant="outline" disabled={!dirty && !!schedule}>
          Save schedule
        </Button>
        {error && <p role="alert">{error}</p>}
      </form>
      <p className="muted">
        The worker must be running. Missed runs are coalesced; busy projects
        skip the occurrence.{" "}
        {schedule?.lastEnqueuedAt
          ? `Last queued: ${new Date(schedule.lastEnqueuedAt).toLocaleString()}`
          : "No scheduled run queued yet."}
      </p>
    </section>
  );
}
