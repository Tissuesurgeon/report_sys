export type Value = 1 | -1 | 0;
export type MaybeValue = Value | null;

/** The one status key used everywhere (the Installation key was removed on 2026-12-16). */
export const STATUS_LABELS = { 1: "Working", [-1]: "Not working", 0: "Repairs" } as const;

export const VALUES: readonly Value[] = [1, -1, 0];

export function labelFor(v: Value): string {
  return STATUS_LABELS[v];
}

/** Tap cycle: not set → 1 → -1 → 0 → not set */
export function cycleValue(v: MaybeValue): MaybeValue {
  if (v === null) return 1;
  if (v === 1) return -1;
  if (v === -1) return 0;
  return null;
}

export function isFault(v: MaybeValue): boolean {
  return v === -1 || v === 0;
}
