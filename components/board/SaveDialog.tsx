"use client";
import { useEffect, useState } from "react";
import Modal from "@/components/Modal";

type Props = {
  weekLabel: string;
  todayName: string | null;
  cabinsChanged: number;
  newMinus1: number;
  new0: number;
  keyLabels: { minus1: string; zero: string };
  busy: boolean;
  serverError: string | null;
  onCancel: () => void;
  onSave: (name: string) => void;
};

export default function SaveDialog(p: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/inspectors/recent").then((r) => (r.ok ? r.json() : { names: [] })).then((j) => setRecent(j.names ?? [])).catch(() => {});
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 2) { setError("Enter the inspector's name to save."); return; }
    if (n.length > 60) { setError("Keep the name under 60 characters."); return; }
    setError(null);
    p.onSave(n);
  }

  return (
    <Modal title="Save week" onClose={p.onCancel} labelledBy="save-title">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-mute">Week</dt><dd className="cond text-[15px]">{p.weekLabel}</dd>
          {p.todayName && (<><dt className="text-mute">Today</dt><dd className="cond text-[15px]">{p.todayName}</dd></>)}
          <dt className="text-mute">Cabins changed</dt><dd className="cond text-[15px]">{p.cabinsChanged}</dd>
          <dt className="text-mute">New {p.keyLabels.minus1.toLowerCase()} (-1)</dt><dd className="cond text-[15px] text-bad-text">{p.newMinus1}</dd>
          <dt className="text-mute">New {p.keyLabels.zero.toLowerCase()} (0)</dt><dd className="cond text-[15px] text-rep-text">{p.new0}</dd>
        </dl>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm">Inspector&apos;s name</span>
          <input className="input" value={name} maxLength={60} autoComplete="off" name="inspector"
            aria-invalid={!!error} aria-describedby={error ? "inspector-error" : undefined}
            onChange={(e) => { setName(e.target.value); if (error) setError(null); }} />
          {error && <span id="inspector-error" role="alert" className="text-sm text-bad-text">{error}</span>}
        </label>
        {recent.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="Recent inspectors">
            {recent.map((r) => (
              <button key={r} type="button" className="pill border border-line hover:border-lat min-h-8" onClick={() => { setName(r); setError(null); }}>{r}</button>
            ))}
          </div>
        )}
        {p.serverError && <p role="alert" className="text-sm text-bad-text">{p.serverError}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={p.onCancel}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={p.busy}>{p.busy ? "Saving…" : "Save week"}</button>
        </div>
      </form>
    </Modal>
  );
}
