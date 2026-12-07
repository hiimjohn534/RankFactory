"use client";
import { useState } from "react";
import { Button } from "../../../packages/ui/button";
export default function SignIn({
  message,
  onSuccess,
}: {
  message: string;
  onSuccess: () => Promise<unknown>;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="login card">
      <div className="brand" style={{ color: "#176b58" }}>
        RankFactory
      </div>
      <h1>Sign in</h1>
      <p>Access your private website workspace.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          void fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          })
            .then(async (r) => {
              const body = await r.json();
              if (!r.ok) throw Error(body.error);
              setPassword("");
              await onSuccess();
            })
            .catch((e) => setError(e.message))
            .finally(() => setBusy(false));
        }}
      >
        <fieldset disabled={busy} className="studio-fields">
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              required
              autoComplete="username"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              maxLength={1024}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {(error || message) && (
            <p role="alert" className="notice error">
              {error || message}
            </p>
          )}
          <Button type="submit">{busy ? "Signing in…" : "Sign in"}</Button>
        </fieldset>
      </form>
      <p className="muted">
        Accounts are provisioned by the administrator. Public registration is
        closed. If you need an account or password reset, contact your
        administrator.
      </p>
    </main>
  );
}
