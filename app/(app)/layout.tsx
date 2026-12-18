import { BottomTabs } from "@/components/Tabs";

// Auth is enforced by middleware.ts; this layout only adds the shared chrome.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh pb-[72px] tab:pb-0">
      {children}
      <BottomTabs />
    </div>
  );
}
