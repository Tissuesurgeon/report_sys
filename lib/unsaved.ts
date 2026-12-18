// Tiny client-side flag so in-app navigation can warn about unsaved Board changes.
let dirty = false;
export function setUnsaved(v: boolean) {
  dirty = v;
}
export function hasUnsaved() {
  return dirty;
}
export function confirmLeave(): boolean {
  if (!dirty) return true;
  const ok = window.confirm("You have unsaved changes on the Board. Leave without saving?");
  if (ok) dirty = false;
  return ok;
}
