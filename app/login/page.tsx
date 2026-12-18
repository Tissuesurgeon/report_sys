import LoginForm from "./LoginForm";

const DECOR: (1 | -1 | 0 | null)[][] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, -1, 1, 1, 1, 1, 0, 1, 1],
  [1, 1, 1, null, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, -1, 1, 1, 1],
  [0, 1, 1, 1, 1, 1, 1, null, 1],
];

export default function LoginPage() {
  return (
    <main className="min-h-dvh grid tab:grid-cols-2">
      <section className="bg-top border-b tab:border-b-0 tab:border-r border-line px-8 py-10 tab:p-14 flex flex-col justify-center gap-4">
        <div className="eyebrow">Northern border project</div>
        <h1 className="text-[34px] leading-none font-bold">Cabin occupancy</h1>
        <p className="text-mute max-w-sm">Weekly equipment checks for 50 border cabins: record, review and export.</p>
        <div className="flex gap-3 mt-4" aria-hidden>
          {DECOR.map((tile, t) => (
            <div key={t} className="grid grid-cols-3 gap-[3px] p-[5px] rounded-md bg-card border border-line">
              {tile.map((v, i) => (
                <span key={i} className={`sq v-${v === null ? "null" : v} w-[9px] h-[9px] rounded-[2px]`} />
              ))}
            </div>
          ))}
        </div>
      </section>
      <section className="flex items-center justify-center px-6 py-10">
        <LoginForm />
      </section>
    </main>
  );
}
