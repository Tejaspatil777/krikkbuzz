import type { ReactNode } from 'react'

export interface HeroStat {
  label: string
  value: string
}

export function PageHero({
  eyebrow,
  eyebrowIcon,
  title,
  subtitle,
  actions,
  stats,
}: {
  eyebrow: string
  eyebrowIcon?: ReactNode
  title: string
  subtitle?: string
  actions?: ReactNode
  stats?: HeroStat[]
}) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2545] via-[#123866] to-[#0e5aa7] p-5 text-white shadow-[0_20px_48px_-24px_rgba(11,37,69,0.52)] sm:p-6 lg:p-7">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-16 h-60 w-60 rounded-full bg-sky-300/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-cyan-300/15 blur-3xl"
      />

      <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-sky-100 backdrop-blur-sm">
            {eyebrowIcon}
            <span>{eyebrow}</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-sky-100/85 sm:text-sm">
              {subtitle}
            </p>
          ) : null}
        </div>

        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      {stats && stats.length > 0 ? (
        <div className="relative mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:flex lg:flex-wrap lg:gap-3">
          {stats.map((stat, idx) => (
            <div
              key={stat.label}
              className={`rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-sm lg:min-w-[140px] ${
                stats.length === 3 && idx === 2 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-200/85">
                {stat.label}
              </p>
              <p className="mt-0.5 text-sm font-extrabold tabular-nums text-white sm:text-base">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  )
}
