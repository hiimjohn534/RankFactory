import { createHash } from "node:crypto";
// One container currently serves this dashboard. Supabase also applies its own
// auth rate limits; this bounded process-local guard limits repeated attempts.
export class LoginLimiter {
  private attempts = new Map<string, { count: number; until: number }>();
  check(email: string, now = Date.now()) {
    for (const [key, entry] of this.attempts)
      if (entry.until <= now) this.attempts.delete(key);
    const key = createHash("sha256")
      .update(email.trim().toLowerCase())
      .digest("hex");
    const entry = this.attempts.get(key);
    if (entry) {
      if (entry.count >= 10) return false;
      entry.count++;
      return true;
    }
    if (this.attempts.size >= 2000) return false;
    this.attempts.set(key, { count: 1, until: now + 10 * 60000 });
    return true;
  }
}
export const loginLimiter = new LoginLimiter();
