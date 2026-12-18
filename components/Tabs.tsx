"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, FileSpreadsheet, History, LayoutGrid, LogOut } from "lucide-react";
import { confirmLeave } from "@/lib/unsaved";

export const TABS = [
  { href: "/", match: "/week", label: "Board", icon: LayoutGrid },
  { href: "/history", match: "/history", label: "History", icon: History },
  { href: "/report", match: "/report", label: "Report", icon: FileSpreadsheet },
  { href: "/sites", match: "/sites", label: "Sites", icon: Building2 },
] as const;

function isActive(path: string, match: string) {
  return path === match || path.startsWith(match + "/") || (match === "/week" && path === "/");
}

async function signOut() {
  if (!confirmLeave()) return;
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.assign("/login");
}

function guard(e: React.MouseEvent) {
  if (!confirmLeave()) e.preventDefault();
}

/** Desktop tabs (inside the header band). */
export function HeaderTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden tab:flex items-stretch gap-1 self-stretch">
      {TABS.map((t) => {
        const active = isActive(path, t.match);
        return (
          <Link key={t.href} href={t.href} onClick={guard} aria-current={active ? "page" : undefined}
            className={`tab flex items-center px-3 text-[17px] font-medium border-b-[3px] ${active ? "border-lat text-ink" : "border-transparent text-mute hover:text-ink"}`}>
            {t.label}
          </Link>
        );
      })}
      <button onClick={signOut} title="Sign out" aria-label="Sign out" className="flex items-center px-3 text-mute hover:text-ink border-b-[3px] border-transparent">
        <LogOut size={18} />
      </button>
    </nav>
  );
}

/** Phone bottom tab bar (<700 px). */
export function BottomTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="tab:hidden fixed bottom-0 inset-x-0 z-30 bg-top border-t border-line grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
      {TABS.map((t) => {
        const active = isActive(path, t.match);
        const Icon = t.icon;
        return (
          <Link key={t.href} href={t.href} onClick={guard} aria-current={active ? "page" : undefined}
            className={`tab flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[12px] ${active ? "text-lat" : "text-mute"}`}>
            <Icon size={20} />
            {t.label}
          </Link>
        );
      })}
      <button onClick={signOut} aria-label="Sign out" className="flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[12px] text-mute">
        <LogOut size={20} />
        Sign out
      </button>
    </nav>
  );
}
