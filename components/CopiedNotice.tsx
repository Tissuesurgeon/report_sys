"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

/** One-time data-quality notice; dismissal is remembered in localStorage. */
export default function CopiedNotice({ lines }: { lines: string[] }) {
  const id = "notice:" + lines.join("|");
  const [show, setShow] = useState(false);
  useEffect(() => { setShow(lines.length > 0 && localStorage.getItem(id) !== "dismissed"); }, [id, lines.length]);
  if (!show) return null;
  return (
    <div role="note" className="card border-rep/60 px-4 py-3 flex gap-3 items-start">
      <AlertTriangle size={18} className="text-rep-text mt-0.5 shrink-0" />
      <div className="flex-1 text-sm">
        {lines.map((l) => <p key={l}>{l}</p>)}
      </div>
      <button type="button" className="btn !min-h-8 !px-2" aria-label="Dismiss notice"
        onClick={() => { localStorage.setItem(id, "dismissed"); setShow(false); }}><X size={16} /></button>
    </div>
  );
}
