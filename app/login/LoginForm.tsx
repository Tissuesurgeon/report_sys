"use client";
import { useState } from "react";

export default function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: fd.get("username"), password: fd.get("password") }),
      });
      if (res.ok) {
        window.location.assign("/");
        return;
      }
      const j = await res.json().catch(() => ({}));
      setError(j.error ?? "Username or password is incorrect.");
    } catch {
      setError("Can't reach the server. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full max-w-sm flex flex-col gap-4" noValidate>
      <h2 className="text-2xl font-bold">Admin sign in</h2>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-mute">Username</span>
        <input className="input" name="username" autoComplete="username" required autoFocus />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-mute">Password</span>
        <input className="input" name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p role="alert" className="text-bad-text text-sm">{error}</p>}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
