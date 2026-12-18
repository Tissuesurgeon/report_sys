"use client";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowUp, GripVertical, Plus } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import Toast, { type ToastMsg } from "@/components/Toast";
import Modal, { ConfirmDialog } from "@/components/Modal";
import type { CommandDTO, ItemDTO, SiteDTO } from "@/lib/data";
import { STATUS_LABELS, VALUES } from "@/lib/keys";
import { registerWarnings, warningSummary } from "@/lib/warnings";

type Register = { commands: CommandDTO[]; sites: SiteDTO[]; items: ItemDTO[] };

async function api(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Request failed");
  return j;
}

function move<T>(arr: T[], from: number, to: number): T[] {
  const a = [...arr];
  const [x] = a.splice(from, 1);
  a.splice(to, 0, x);
  return a;
}

/** Text input that saves on blur when the value changed. */
function BlurInput({ value, onSave, label, className = "", maxLength, placeholder, required }: {
  value: string; onSave: (v: string) => Promise<boolean>; label: string; className?: string; maxLength?: number; placeholder?: string; required?: boolean;
}) {
  const [v, setV] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) { setPrev(value); setV(value); }
  return (
    <input aria-label={label} className={`input !min-h-9 ${className}`} value={v} maxLength={maxLength} placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(value); }}
      onBlur={async () => {
        const t = v.trim();
        if (t === value) return;
        if (required && !t) { setV(value); return; }
        if (!(await onSave(t))) setV(value);
      }} />
  );
}

export default function SitesClient({ initial }: { initial: Register }) {
  const router = useRouter();
  const [reg, setReg] = useState(initial);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [confirm, setConfirm] = useState<null | { title: string; body: string; label: string; run: () => void }>(null);
  const [adding, setAdding] = useState<null | "site" | "command" | "item">(null);
  const [drag, setDrag] = useState<null | { kind: "site" | "item"; id: string }>(null);
  const notify = useCallback((text: string, tone: "ok" | "bad" = "ok") => setToast({ id: Date.now(), text, tone }), []);

  const reload = useCallback(async () => {
    setReg(await api("/api/sites", "GET"));
    router.refresh();
  }, [router]);

  const warnings = useMemo(() => registerWarnings(reg.sites), [reg.sites]);
  const summary = useMemo(() => warningSummary(warnings), [warnings]);
  const activeSites = reg.sites.filter((s) => s.active);
  const usedCommands = new Set(activeSites.map((s) => s.commandId)).size;

  async function patchSite(id: string, data: Partial<SiteDTO>): Promise<boolean> {
    try {
      await api(`/api/sites/${id}`, "PATCH", data);
      await reload();
      notify("Saved");
      return true;
    } catch (e) {
      notify((e as Error).message, "bad");
      return false;
    }
  }

  async function reorderSites(commandId: string, ids: string[]) {
    // Full order = sites in command order, with this command's list replaced.
    const full = reg.commands.flatMap((c) => (c.id === commandId ? ids : reg.sites.filter((s) => s.commandId === c.id).map((s) => s.id)));
    const byId = new Map(reg.sites.map((s) => [s.id, s]));
    setReg({ ...reg, sites: full.map((id, i) => ({ ...byId.get(id)!, sortOrder: i + 1 })) });
    try { await api("/api/sites", "PATCH", { order: full }); router.refresh(); } catch (e) { notify((e as Error).message, "bad"); await reload(); }
  }

  async function reorderCommands(ids: string[]) {
    const byId = new Map(reg.commands.map((c) => [c.id, c]));
    setReg({ ...reg, commands: ids.map((id, i) => ({ ...byId.get(id)!, sortOrder: i + 1 })) });
    try { await api("/api/commands", "PATCH", { order: ids }); await reload(); } catch (e) { notify((e as Error).message, "bad"); await reload(); }
  }

  async function reorderItems(ids: string[]) {
    const byId = new Map(reg.items.map((i) => [i.id, i]));
    setReg({ ...reg, items: ids.map((id, i) => ({ ...byId.get(id)!, tilePosition: i + 1 })) });
    try { await api("/api/equipment", "PATCH", { order: ids }); await reload(); } catch (e) { notify((e as Error).message, "bad"); await reload(); }
  }

  async function patchItem(id: string, data: Partial<ItemDTO>): Promise<boolean> {
    try { await api("/api/equipment", "PATCH", { id, ...data }); await reload(); notify("Saved"); return true; }
    catch (e) { notify((e as Error).message, "bad"); return false; }
  }

  const activeItems = reg.items.filter((i) => i.active);
  const inactiveItems = reg.items.filter((i) => !i.active);

  return (
    <>
      <PageHeader title="Sites" subtitle={`${activeSites.length} cabins · ${usedCommands} commands`} />
      <main className="mx-auto max-w-[1600px] px-4 tab:px-6 py-5 grid gap-5 lg:grid-cols-[1fr_360px] items-start">
        {/* Cabin register */}
        <section className="flex flex-col gap-4 min-w-0" aria-labelledby="reg-title">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="reg-title" className="text-[22px] font-bold">Cabin register</h2>
            <label className="flex items-center gap-2 text-sm text-mute ml-auto min-h-9">
              <input type="checkbox" className="w-4 h-4 accent-[var(--lat)]" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
              Show deactivated
            </label>
            <button type="button" className="btn btn-primary" onClick={() => setAdding("site")}><Plus size={16} />Add cabin</button>
          </div>

          {summary.length > 0 && (
            <div role="note" className="card border-rep/60 px-4 py-3 flex gap-3">
              <AlertTriangle size={18} className="text-rep-text mt-0.5 shrink-0" />
              <div className="text-sm"><b className="cond text-[15px]">Things to check:</b> {summary.join(" · ")}.</div>
            </div>
          )}

          {reg.commands.map((c) => {
            const sites = reg.sites.filter((s) => s.commandId === c.id && (showInactive || s.active));
            if (sites.length === 0) return null;
            const ids = reg.sites.filter((s) => s.commandId === c.id).map((s) => s.id);
            return (
              <div key={c.id} className="card p-3 tab:p-4">
                <h3 className="text-[18px] font-bold mb-2">{c.name}</h3>
                <ul className="flex flex-col divide-y divide-line">
                  {sites.map((s) => {
                    const idx = ids.indexOf(s.id);
                    const ws = warnings.get(s.id) ?? [];
                    return (
                      <li key={s.id} data-testid={`site-row-${s.id}`}
                        draggable={s.active}
                        onDragStart={() => setDrag({ kind: "site", id: s.id })}
                        onDragOver={(e) => { if (drag?.kind === "site" && ids.includes(drag.id)) e.preventDefault(); }}
                        onDrop={() => { if (drag?.kind === "site" && drag.id !== s.id && ids.includes(drag.id)) reorderSites(c.id, move(ids, ids.indexOf(drag.id), idx)); setDrag(null); }}
                        className={`py-2.5 first:pt-0 last:pb-0 flex flex-col gap-2 ${s.active ? "" : "opacity-55"} ${drag?.id === s.id ? "opacity-40" : ""}`}>
                        <div className="grid gap-2 items-center grid-cols-[20px_1fr] tab:grid-cols-[20px_minmax(160px,2fr)_minmax(120px,1.2fr)_80px_110px_auto]">
                          <GripVertical size={16} className="text-mute cursor-grab" aria-hidden />
                          <BlurInput label="Site name" value={s.name} required maxLength={100} onSave={(v) => patchSite(s.id, { name: v })} />
                          <select aria-label="Command" className="input !min-h-9 max-tab:col-start-2" value={s.commandId}
                            onChange={(e) => patchSite(s.id, { commandId: e.target.value })}>
                            {reg.commands.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                          </select>
                          <div className="flex gap-2 max-tab:col-start-2 tab:contents">
                            <BlurInput label="Cabin no" value={s.cabinNo} required maxLength={20} className="cond" onSave={(v) => patchSite(s.id, { cabinNo: v })} />
                            <BlurInput label="Serial no" value={s.serialNo ?? ""} maxLength={40} placeholder="missing" className="cond" onSave={(v) => patchSite(s.id, { serialNo: v || null })} />
                          </div>
                          <div className="flex gap-1 max-tab:col-start-2 justify-end">
                            <button type="button" className="btn !min-h-9 !px-2" aria-label={`Move ${s.name} up`} disabled={idx === 0} onClick={() => reorderSites(c.id, move(ids, idx, idx - 1))}><ArrowUp size={15} /></button>
                            <button type="button" className="btn !min-h-9 !px-2" aria-label={`Move ${s.name} down`} disabled={idx === ids.length - 1} onClick={() => reorderSites(c.id, move(ids, idx, idx + 1))}><ArrowDown size={15} /></button>
                            {s.active ? (
                              <button type="button" className="btn btn-danger !min-h-9" onClick={() => setConfirm({
                                title: `Deactivate ${s.name}?`, label: "Deactivate",
                                body: "It disappears from the Board. Its history stays, and past reports still include it. You can reactivate it later.",
                                run: () => patchSite(s.id, { active: false }),
                              })}>Deactivate</button>
                            ) : (
                              <button type="button" className="btn !min-h-9" onClick={() => patchSite(s.id, { active: true })}>Reactivate</button>
                            )}
                          </div>
                        </div>
                        {ws.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pl-7">
                            {ws.map((w) => <span key={w.text} className="pill bg-rep/15 text-rep-text">{w.text}</span>)}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>

        <div className="flex flex-col gap-5">
          {/* Commands */}
          <section className="card p-4" aria-labelledby="cmd-title">
            <div className="flex items-center mb-3">
              <h2 id="cmd-title" className="text-[20px] font-bold">Commands</h2>
              <button type="button" className="btn ml-auto !min-h-9" onClick={() => setAdding("command")}><Plus size={15} />Add</button>
            </div>
            <ol className="flex flex-col gap-1.5">
              {reg.commands.map((c, i) => (
                <li key={c.id} className="flex items-center gap-1.5">
                  <span className="cond text-mute w-5 text-right">{i + 1}</span>
                  <BlurInput label="Command name" value={c.name} required maxLength={60} onSave={async (v) => {
                    try { await api("/api/commands", "PATCH", { id: c.id, name: v }); await reload(); notify("Saved"); return true; } catch (e) { notify((e as Error).message, "bad"); return false; }
                  }} />
                  <button type="button" className="btn !min-h-9 !px-2" aria-label={`Move ${c.name} up`} disabled={i === 0} onClick={() => reorderCommands(move(reg.commands.map((x) => x.id), i, i - 1))}><ArrowUp size={15} /></button>
                  <button type="button" className="btn !min-h-9 !px-2" aria-label={`Move ${c.name} down`} disabled={i === reg.commands.length - 1} onClick={() => reorderCommands(move(reg.commands.map((x) => x.id), i, i + 1))}><ArrowDown size={15} /></button>
                </li>
              ))}
            </ol>
          </section>

          {/* Tile layout */}
          <section className="card p-4" aria-labelledby="tile-title">
            <div className="flex items-center mb-1">
              <h2 id="tile-title" className="text-[20px] font-bold">Tile layout</h2>
              <button type="button" className="btn ml-auto !min-h-9" onClick={() => setAdding("item")}><Plus size={15} />Add equipment</button>
            </div>
            <p className="text-sm text-mute mb-3">Drag squares to reorder. The order is also the row order in exports.</p>
            <div className="grid grid-cols-3 gap-1.5 w-[180px] mb-4" aria-label="Tile preview">
              {activeItems.map((it, i) => (
                <div key={it.id} draggable
                  onDragStart={() => setDrag({ kind: "item", id: it.id })}
                  onDragOver={(e) => { if (drag?.kind === "item") e.preventDefault(); }}
                  onDrop={() => {
                    if (drag?.kind === "item" && drag.id !== it.id) {
                      const act = activeItems.map((x) => x.id);
                      reorderItems([...move(act, act.indexOf(drag.id), i), ...inactiveItems.map((x) => x.id)]);
                    }
                    setDrag(null);
                  }}
                  className="sq v-1 h-12 text-[13px] cursor-grab" title={it.name}>{it.shortLabel}</div>
              ))}
            </div>
            <ol className="flex flex-col gap-2">
              {activeItems.map((it, i) => {
                const act = activeItems.map((x) => x.id);
                const rest = inactiveItems.map((x) => x.id);
                return (
                  <li key={it.id} className="grid grid-cols-[64px_1fr] gap-1.5 items-center">
                    <BlurInput label={`Short label for ${it.name}`} value={it.shortLabel} required maxLength={5} className="cond uppercase" onSave={(v) => patchItem(it.id, { shortLabel: v })} />
                    <BlurInput label="Equipment name" value={it.name} required maxLength={100} onSave={(v) => patchItem(it.id, { name: v })} />
                    <div className="col-start-2 flex gap-1 justify-end">
                      <button type="button" className="btn !min-h-8 !px-2" aria-label={`Move ${it.name} earlier`} disabled={i === 0} onClick={() => reorderItems([...move(act, i, i - 1), ...rest])}><ArrowUp size={14} /></button>
                      <button type="button" className="btn !min-h-8 !px-2" aria-label={`Move ${it.name} later`} disabled={i === act.length - 1} onClick={() => reorderItems([...move(act, i, i + 1), ...rest])}><ArrowDown size={14} /></button>
                      <button type="button" className="btn btn-danger !min-h-8" onClick={() => setConfirm({
                        title: `Deactivate ${it.name}?`, label: "Deactivate",
                        body: "It disappears from tiles, the Board counts and new reports. Saved values are kept.",
                        run: () => patchItem(it.id, { active: false }),
                      })}>Deactivate</button>
                    </div>
                  </li>
                );
              })}
            </ol>
            {inactiveItems.length > 0 && (
              <div className="mt-3 text-sm">
                <div className="text-mute mb-1">Deactivated</div>
                {inactiveItems.map((it) => (
                  <div key={it.id} className="flex items-center gap-2 min-h-9">
                    <span className="cond">{it.shortLabel}</span><span className="text-mute flex-1">{it.name}</span>
                    <button type="button" className="btn !min-h-8" onClick={() => patchItem(it.id, { active: true })}>Reactivate</button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Status keys */}
          <section className="card p-4" aria-labelledby="keys-title">
            <h2 id="keys-title" className="text-[20px] font-bold mb-3">Status key</h2>
            <ul className="flex flex-col gap-1.5">
              {VALUES.map((v) => (
                <li key={v} className="flex items-center gap-2 text-sm">
                  <span className={`sq v-${v} w-8 h-6 text-[12px]`}>{v}</span>
                  <span>{STATUS_LABELS[v]}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>

      {adding === "site" && <AddSite commands={reg.commands} onClose={() => setAdding(null)} onDone={async (name) => { setAdding(null); await reload(); notify(`Added ${name}`); }} onError={(m) => notify(m, "bad")} />}
      {adding === "command" && <AddSimple title="Add command" fields={[{ name: "name", label: "Command name", max: 60 }]} url="/api/commands" onClose={() => setAdding(null)} onDone={async () => { setAdding(null); await reload(); notify("Command added"); }} />}
      {adding === "item" && <AddSimple title="Add equipment" fields={[{ name: "name", label: "Name", max: 100 }, { name: "shortLabel", label: "Short label (max 5)", max: 5 }]} url="/api/equipment" onClose={() => setAdding(null)} onDone={async () => { setAdding(null); await reload(); notify("Equipment added"); }} />}
      {confirm && <ConfirmDialog title={confirm.title} body={confirm.body} confirmLabel={confirm.label} danger onClose={() => setConfirm(null)} onConfirm={() => { confirm.run(); setConfirm(null); }} />}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

function AddSite({ commands, onClose, onDone, onError }: { commands: CommandDTO[]; onClose: () => void; onDone: (name: string) => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = { commandId: String(fd.get("commandId")), name: String(fd.get("name")).trim(), cabinNo: String(fd.get("cabinNo")).trim(), serialNo: String(fd.get("serialNo")).trim() || null };
    if (!body.name || !body.cabinNo) { setErr("Site name and cabin no are required."); return; }
    setBusy(true);
    try { await api("/api/sites", "POST", body); onDone(body.name); } catch (x) { onError((x as Error).message); setBusy(false); }
  }
  return (
    <Modal title="Add cabin" onClose={onClose} labelledBy="add-site-title">
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label className="flex flex-col gap-1"><span className="text-sm text-mute">Command</span>
          <select name="commandId" className="input">{commands.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="flex flex-col gap-1"><span className="text-sm text-mute">Site name</span><input name="name" className="input" maxLength={100} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1"><span className="text-sm text-mute">Cabin no</span><input name="cabinNo" className="input" maxLength={20} /></label>
          <label className="flex flex-col gap-1"><span className="text-sm text-mute">Serial no</span><input name="serialNo" className="input" maxLength={40} /></label>
        </div>
        {err && <p role="alert" className="text-sm text-bad-text">{err}</p>}
        <div className="flex justify-end gap-2 mt-1">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>Add cabin</button>
        </div>
      </form>
    </Modal>
  );
}

function AddSimple({ title, fields, url, onClose, onDone }: { title: string; fields: { name: string; label: string; max: number }[]; url: string; onClose: () => void; onDone: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fields.map((f) => [f.name, String(fd.get(f.name)).trim()]));
    if (fields.some((f) => !body[f.name])) { setErr("Fill in every field."); return; }
    try { await api(url, "POST", body); onDone(); } catch (x) { setErr((x as Error).message); }
  }
  return (
    <Modal title={title} onClose={onClose} labelledBy="add-simple-title">
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        {fields.map((f) => (
          <label key={f.name} className="flex flex-col gap-1"><span className="text-sm text-mute">{f.label}</span><input name={f.name} className="input" maxLength={f.max} /></label>
        ))}
        {err && <p role="alert" className="text-sm text-bad-text">{err}</p>}
        <div className="flex justify-end gap-2 mt-1">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">Add</button>
        </div>
      </form>
    </Modal>
  );
}
