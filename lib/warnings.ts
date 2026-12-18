/** Register warnings (spec 5.5): shown only, never auto-fixed. Pure; runs on server and client. */
export type WarnSite = { id: string; name: string; cabinNo: string; serialNo: string | null; active: boolean };
export type SiteWarning = { kind: "noSerial" | "shared"; text: string; shares?: { cabin: boolean; serial: boolean }; otherId?: string };

export function registerWarnings(sites: WarnSite[]): Map<string, SiteWarning[]> {
  const active = sites.filter((s) => s.active);
  const out = new Map<string, SiteWarning[]>();
  const add = (id: string, w: SiteWarning) => { if (!out.has(id)) out.set(id, []); out.get(id)!.push(w); };
  const firstBy = (key: (s: WarnSite) => string | null) => {
    const m = new Map<string, WarnSite>();
    for (const s of active) { const k = key(s); if (k && !m.has(k)) m.set(k, s); }
    return m;
  };
  const norm = (v: string | null) => (v ? v.trim().toLowerCase() : null);
  const byCabin = firstBy((s) => norm(s.cabinNo));
  const bySerial = firstBy((s) => norm(s.serialNo));
  const count = (key: (s: WarnSite) => string | null, k: string) => active.filter((s) => key(s) === k).length;

  for (const s of active) {
    if (!s.serialNo?.trim()) add(s.id, { kind: "noSerial", text: "no serial" });
    const c = norm(s.cabinNo), sr = norm(s.serialNo);
    const sameCabin = c && count((x) => norm(x.cabinNo), c) > 1;
    const sameSerial = sr && count((x) => norm(x.serialNo), sr) > 1;
    if (sameCabin || sameSerial) {
      const first = (sameCabin ? byCabin.get(c!) : bySerial.get(sr!))!;
      const what = sameCabin && sameSerial ? "cabin & serial" : sameCabin ? "cabin no" : "serial";
      const shares = { cabin: !!sameCabin, serial: !!sameSerial };
      if (first.id !== s.id) add(s.id, { kind: "shared", shares, text: `same ${what} as ${first.name}`, otherId: first.id });
      else add(s.id, { kind: "shared", shares, text: `${what} shared` });
    }
  }
  return out;
}

export function warningSummary(w: Map<string, SiteWarning[]>): string[] {
  const all = [...w.values()].flat();
  const noSerial = all.filter((x) => x.kind === "noSerial").length;
  const dupCabin = [...w.values()].filter((ws) => ws.some((x) => x.shares?.cabin)).length;
  const dupSerial = [...w.values()].filter((ws) => ws.some((x) => x.shares?.serial)).length;
  const lines: string[] = [];
  if (noSerial) lines.push(`${noSerial} cabin${noSerial === 1 ? " has" : "s have"} no serial number`);
  if (dupCabin) lines.push(`${dupCabin} cabins share a cabin number`);
  if (dupSerial) lines.push(`${dupSerial} cabins share a serial number`);
  return lines;
}
