import { HeaderTabs } from "./Tabs";

/** Header band: eyebrow, title + subtitle on one line, tabs on the right. `aside` holds the key number. */
export default function PageHeader({ title, subtitle, aside, children }: {
  title: string; subtitle?: React.ReactNode; aside?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <header className="bg-top border-b border-line">
      <div className="mx-auto max-w-[1600px] px-4 tab:px-6 flex items-stretch gap-4">
        <div className="flex-1 min-w-0 py-3 tab:py-4">
          <div className="eyebrow hidden tab:block">Cabin occupancy · northern border project</div>
          <div className="flex items-center gap-3">
            <h1 className="text-[26px] tab:text-[30px] leading-tight font-bold flex flex-wrap items-baseline gap-x-3 min-w-0">
              <span>{title}</span>
              {subtitle && <span className="text-mute font-medium text-[18px] tab:text-[22px]">{subtitle}</span>}
            </h1>
            {aside && <div className="ml-auto tab:ml-6">{aside}</div>}
          </div>
        </div>
        <HeaderTabs />
      </div>
      {children}
    </header>
  );
}
