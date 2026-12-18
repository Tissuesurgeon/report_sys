/** Single source of "now". APP_NOW (ISO date or datetime) pins it in tests and e2e runs. */
export function now(): Date {
  const pinned = process.env.APP_NOW;
  if (pinned) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(pinned) ? fromYmdLocal(pinned, 10) : new Date(pinned);
    if (!isNaN(d.getTime())) return d;
  }
  return new Date();
}

function fromYmdLocal(s: string, hour = 0): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, hour);
}
