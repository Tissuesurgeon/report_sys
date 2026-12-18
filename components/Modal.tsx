"use client";
import { useEffect, useRef } from "react";

/** Accessible modal on a dark backdrop (the only place rgba(0,0,0,.6) is used). */
export default function Modal({ title, onClose, children, labelledBy = "modal-title" }: {
  title: string; onClose: () => void; children: React.ReactNode; labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("input, button, textarea, select");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>("input, button:not(:disabled), textarea, select, a[href]")];
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="anim-fade fixed inset-0 z-50 flex items-end tab:items-center justify-center p-0 tab:p-6" style={{ background: "rgba(0,0,0,.6)" }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy}
        className="anim-rise card w-full tab:max-w-md p-5 rounded-b-none tab:rounded-[13px] max-h-[90dvh] overflow-auto">
        <h2 id={labelledBy} className="text-[22px] font-bold mb-3">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, body, confirmLabel, danger, onConfirm, onClose }: {
  title: string; body: React.ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose} labelledBy="confirm-title">
      <div className="text-mute mb-5">{body}</div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className={`btn ${danger ? "btn-primary !bg-bad !border-bad !text-white" : "btn-primary"}`} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}
