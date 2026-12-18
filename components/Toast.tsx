"use client";
import { useEffect } from "react";

export type ToastMsg = { id: number; text: string; tone?: "ok" | "bad" };

export default function Toast({ toast, onDone }: { toast: ToastMsg | null; onDone: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [toast, onDone]);
  return (
    <div aria-live="polite" className="fixed z-[60] left-1/2 -translate-x-1/2 bottom-[150px] tab:bottom-24 pointer-events-none">
      {toast && (
        <div key={toast.id} role="status" className={`anim-rise card px-4 py-2.5 cond text-[16px] font-medium border ${toast.tone === "bad" ? "border-bad text-bad-text" : "border-ok text-ok-text"}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
