'use client'

import Link from 'next/link'
import { useState } from 'react'
import type {
  BattingEntryDto,
  BowlingEntryDto,
  LineupPlayerDto,
  ScoreboardSummaryDto,
} from '@/lib/types'

interface ScorecardTablesProps {
  batting: BattingEntryDto[]
  bowling: BowlingEntryDto[]
  scoreboards: ScoreboardSummaryDto[]
  localTeam: { id: number; name: string; code: string }
  visitorTeam: { id: number; name: string; code: string }
}

function getInningsKeys(
  batting: BattingEntryDto[],
  scoreboards: ScoreboardSummaryDto[],
): string[] {
  const keys = new Set<string>()
  for (const b of batting) keys.add(b.scoreboard)
  for (const s of scoreboards) keys.add(s.scoreboard)
  return Array.from(keys).sort((a, b) => a.localeCompare(b))
}

function getInningsLabel(
  sbKey: string,
  batting: BattingEntryDto[],
  scoreboards: ScoreboardSummaryDto[],
  localTeam: { id: number; name: string; code: string },
  visitorTeam: { id: number; name: string; code: string },
): { title: string; shortTitle: string; summary: string | null } {
  const totalRow = scoreboards.find((s) => s.scoreboard === sbKey && s.type === 'total')
  const teamId =
    totalRow?.teamId ?? batting.find((b) => b.scoreboard === sbKey)?.teamId ?? null
  const teamName =
    teamId === localTeam.id
      ? localTeam.name
      : teamId === visitorTeam.id
        ? visitorTeam.name
        : totalRow?.teamName ?? sbKey
  const teamCode =
    teamId === localTeam.id
      ? localTeam.code
      : teamId === visitorTeam.id
        ? visitorTeam.code
        : teamName.slice(0, 3).toUpperCase()
  const innNum = sbKey.match(/\d+/)?.[0] ?? sbKey
  const summary = totalRow ? `${totalRow.total}/${totalRow.wickets} (${totalRow.overs})` : null
  return { title: `${teamName} · Inn ${innNum}`, shortTitle: `${teamCode} · Inn ${innNum}`, summary }
}

export function ScorecardTables({
  batting,
  bowling,
  scoreboards,
  localTeam,
  visitorTeam,
}: ScorecardTablesProps) {
  const inningsKeys = getInningsKeys(batting, scoreboards)
  const [selectedInnings, setSelectedInnings] = useState<string | null>(null)

  if (inningsKeys.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
        <p className="text-sm font-bold text-kb-text">Scorecard not available yet</p>
        <p className="mt-1 text-xs text-kb-muted">
          Innings batting and bowling statistics will appear once published by Sportmonks.
        </p>
      </div>
    )
  }

  const activeKey =
    selectedInnings && inningsKeys.includes(selectedInnings) ? selectedInnings : inningsKeys[0]

  const innBatting = batting.filter((b) => b.scoreboard === activeKey)
  const innBowling = bowling.filter((b) => b.scoreboard === activeKey)
  const extraRow = scoreboards.find((s) => s.scoreboard === activeKey && s.type === 'extra')
  const totalRow = scoreboards.find((s) => s.scoreboard === activeKey && s.type === 'total')

  const fow = innBatting
    .filter((b) => b.fowScore !== null && b.fowBalls !== null)
    .sort((a, b) => (a.fowBalls ?? 0) - (b.fowBalls ?? 0))

  const extraTotal = extraRow
    ? extraRow.wide + extraRow.noballRuns + extraRow.bye + extraRow.legBye + extraRow.penalty
    : 0

  return (
    <div className="space-y-4">
      {/* Innings selector — 2 clean equal cards on mobile, inline pills on sm+ */}
      <div
        role="tablist"
        aria-label="Match innings"
        className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
      >
        {inningsKeys.map((key) => {
          const info = getInningsLabel(key, batting, scoreboards, localTeam, visitorTeam)
          const active = key === activeKey
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedInnings(key)}
              className={`flex min-h-[48px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left transition-colors sm:flex-row sm:items-center sm:gap-2 sm:px-3.5 ${
                active
                  ? 'border-[#1677C8] bg-[#1677C8] text-white'
                  : 'border-kb-border bg-kb-card text-kb-text hover:bg-kb-surface'
              }`}
            >
              <span className="text-xs font-bold sm:hidden">{info.shortTitle}</span>
              <span className="hidden text-xs font-bold sm:inline">{info.title}</span>
              {info.summary ? (
                <span
                  className={`text-[11px] font-extrabold tabular-nums sm:text-xs ${
                    active ? 'text-sky-100' : 'text-kb-primary'
                  }`}
                >
                  {info.summary}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {/* Side-by-side Batting & Bowling on large screens; clean full-width stacked on mobile */}
      <div className="grid items-start gap-4 xl:grid-cols-12">
        {/* Batting Table — ZERO horizontal scroll at 360px! */}
        <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs xl:col-span-7">
          <div className="flex items-center justify-between gap-2 border-b border-kb-border border-l-4 border-l-[#1677C8] bg-kb-surface px-3 py-2.5 sm:px-3.5">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-kb-text">
              Batting
            </h3>
            {totalRow ? (
              <span className="text-sm font-extrabold tabular-nums text-kb-primary">
                {totalRow.total}/{totalRow.wickets} ({totalRow.overs} ov)
              </span>
            ) : null}
          </div>

        <table className="w-full table-fixed border-collapse text-left sm:table-auto">
          <thead className="border-b border-kb-border text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
            <tr>
              <th scope="col" className="w-[44%] py-2 pr-1 pl-3 sm:w-auto sm:py-2.5 sm:pr-2 sm:pl-3.5">
                Batter
              </th>
              <th scope="col" className="w-[11%] px-1 py-2 text-right sm:w-auto sm:px-2 sm:py-2.5">
                R
              </th>
              <th scope="col" className="w-[11%] px-1 py-2 text-right sm:w-auto sm:px-2 sm:py-2.5">
                B
              </th>
              <th scope="col" className="w-[9%] px-1 py-2 text-right sm:w-auto sm:px-2 sm:py-2.5">
                4s
              </th>
              <th scope="col" className="w-[9%] px-1 py-2 text-right sm:w-auto sm:px-2 sm:py-2.5">
                6s
              </th>
              <th scope="col" className="w-[16%] py-2 pr-3 pl-1 text-right sm:w-auto sm:py-2.5 sm:pr-3.5 sm:pl-2">
                SR
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-kb-border text-xs sm:text-sm">
            {innBatting.map((b) => (
              <tr key={`${b.scoreboard}-${b.playerId}-${b.sort}`} className="hover:bg-kb-surface/40">
                <td className="py-2 pr-1 pl-3 align-top sm:py-2.5 sm:pr-2 sm:pl-3.5">
                  <Link
                    href={`/player?id=${b.playerId}`}
                    className="block leading-tight font-semibold text-kb-primary hover:underline"
                  >
                    {b.name}
                  </Link>
                  <p className="mt-0.5 break-words text-[10px] leading-tight text-kb-muted sm:text-[11px]">
                    {b.dismissal}
                  </p>
                </td>
                <td className="px-1 py-2 text-right align-top font-extrabold tabular-nums text-kb-text sm:px-2 sm:py-2.5">
                  {b.runs}
                </td>
                <td className="px-1 py-2 text-right align-top tabular-nums text-kb-muted sm:px-2 sm:py-2.5">
                  {b.balls}
                </td>
                <td className="px-1 py-2 text-right align-top tabular-nums text-kb-muted sm:px-2 sm:py-2.5">
                  {b.fours}
                </td>
                <td className="px-1 py-2 text-right align-top tabular-nums text-kb-muted sm:px-2 sm:py-2.5">
                  {b.sixes}
                </td>
                <td className="py-2 pr-3 pl-1 text-right align-top tabular-nums text-kb-muted sm:py-2.5 sm:pr-3.5 sm:pl-2">
                  {b.strikeRate.toFixed(1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Extras breakdown */}
        {extraRow ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-kb-border bg-kb-surface/50 px-3 py-2 text-xs sm:px-3.5">
            <span className="font-bold text-kb-text">Extras</span>
            <span className="tabular-nums text-kb-muted">
              <strong className="text-kb-text">{extraTotal}</strong> (b {extraRow.bye}, lb{' '}
              {extraRow.legBye}, w {extraRow.wide}, nb {extraRow.noballRuns}
              {extraRow.penalty > 0 ? `, p ${extraRow.penalty}` : ''})
            </span>
          </div>
        ) : null}
      </div>

      {/* Bowling Table — ZERO horizontal scroll at 360px (wd/nb compact subline on mobile, full columns on sm+) */}
      {innBowling.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs xl:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-kb-border border-l-4 border-l-[#1677C8] bg-kb-surface px-3 py-2.5 sm:px-3.5">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-kb-text">
              Bowling
            </h3>
            <span className="text-xs font-bold text-kb-muted">
              {innBowling.length} bowlers
            </span>
          </div>

          <table className="w-full table-fixed border-collapse text-left sm:table-auto">
            <thead className="border-b border-kb-border text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
              <tr>
                <th scope="col" className="w-[40%] py-2 pr-1 pl-3 sm:w-auto sm:py-2.5 sm:pr-2 sm:pl-3.5">
                  Bowler
                </th>
                <th scope="col" className="w-[12%] px-1 py-2 text-right sm:w-auto sm:px-2 sm:py-2.5">
                  O
                </th>
                <th scope="col" className="w-[9%] px-1 py-2 text-right sm:w-auto sm:px-2 sm:py-2.5">
                  M
                </th>
                <th scope="col" className="w-[12%] px-1 py-2 text-right sm:w-auto sm:px-2 sm:py-2.5">
                  R
                </th>
                <th scope="col" className="w-[10%] px-1 py-2 text-right sm:w-auto sm:px-2 sm:py-2.5">
                  W
                </th>
                <th scope="col" className="w-[17%] py-2 pr-3 pl-1 text-right sm:w-auto sm:px-2 sm:py-2.5">
                  Econ
                </th>
                <th scope="col" className="hidden px-2 py-2.5 text-right sm:table-cell">
                  Wd
                </th>
                <th scope="col" className="hidden py-2.5 pr-3.5 pl-2 text-right sm:table-cell">
                  NB
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kb-border text-xs sm:text-sm">
              {innBowling.map((b) => (
                <tr key={`${b.scoreboard}-${b.playerId}-${b.sort}`} className="hover:bg-kb-surface/40">
                  <td className="py-2 pr-1 pl-3 align-top sm:py-2.5 sm:pr-2 sm:pl-3.5">
                    <Link
                      href={`/player?id=${b.playerId}`}
                      className="block leading-tight font-semibold text-kb-primary hover:underline"
                    >
                      {b.name}
                    </Link>
                    {(b.wides > 0 || b.noballs > 0) ? (
                      <p className="mt-0.5 text-[10px] text-kb-muted sm:hidden">
                        {[
                          b.wides > 0 ? `${b.wides} wd` : '',
                          b.noballs > 0 ? `${b.noballs} nb` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-1 py-2 text-right align-top tabular-nums text-kb-text sm:px-2 sm:py-2.5">
                    {b.overs}
                  </td>
                  <td className="px-1 py-2 text-right align-top tabular-nums text-kb-muted sm:px-2 sm:py-2.5">
                    {b.maidens}
                  </td>
                  <td className="px-1 py-2 text-right align-top tabular-nums text-kb-muted sm:px-2 sm:py-2.5">
                    {b.runs}
                  </td>
                  <td className="px-1 py-2 text-right align-top font-extrabold tabular-nums text-kb-primary sm:px-2 sm:py-2.5">
                    {b.wickets}
                  </td>
                  <td className="py-2 pr-3 pl-1 text-right align-top tabular-nums text-kb-muted sm:px-2 sm:py-2.5">
                    {b.economy.toFixed(2)}
                  </td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-kb-muted sm:table-cell">
                    {b.wides}
                  </td>
                  <td className="hidden py-2.5 pr-3.5 pl-2 text-right tabular-nums text-kb-muted sm:table-cell">
                    {b.noballs}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      </div>

      {/* Fall of Wickets */}
      {fow.length > 0 ? (
        <div className="rounded-xl border border-kb-border bg-kb-card p-3 shadow-xs sm:p-3.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-kb-text">
            Fall of Wickets
          </h3>
          <div className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
            {fow.map((item, idx) => (
              <span
                key={`${item.playerId}-${idx}`}
                className="rounded-lg border border-kb-border bg-kb-surface/60 px-2 py-1 text-[11px] text-kb-text tabular-nums sm:px-2.5 sm:text-xs"
              >
                <strong>
                  {item.fowScore}-{idx + 1}
                </strong>{' '}
                ({item.name}, {item.fowBalls} ov)
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function PlayingXiPanel({
  lineup,
  localTeam,
  visitorTeam,
}: {
  lineup: LineupPlayerDto[]
  localTeam: { id: number; name: string; code: string }
  visitorTeam: { id: number; name: string; code: string }
}) {
  if (lineup.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
        <p className="text-sm font-bold text-kb-text">Confirmed Playing XI not announced yet</p>
        <p className="mt-1 text-xs text-kb-muted">
          We never display predicted lineups as confirmed playing XI.
        </p>
      </div>
    )
  }

  const teams = [localTeam, visitorTeam]
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {teams.map((team, idx) => {
        const players = lineup.filter((p) => p.teamId === team.id && !p.isSubstitute)
        const subs = lineup.filter((p) => p.teamId === team.id && p.isSubstitute)
        return (
          <section
            key={`${idx}-${team.id}`}
            className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs"
          >
            <div className="border-b border-kb-border bg-kb-surface px-3.5 py-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-kb-text">
                {team.name} · Confirmed XI
              </h3>
            </div>
            <ul className="divide-y divide-kb-border">
              {players.map((p, pIdx) => (
                <li key={`${team.id}-${pIdx}-${p.id}`} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <Link
                      href={`/player?id=${p.id}`}
                      className="font-semibold text-kb-primary hover:underline"
                    >
                      {p.name}
                    </Link>
                    {p.isCaptain ? (
                      <span className="ml-1.5 rounded bg-kb-surface px-1 py-0.5 text-[10px] font-bold text-kb-primary">
                        C
                      </span>
                    ) : null}
                    {p.isWicketkeeper ? (
                      <span className="ml-1 rounded bg-kb-surface px-1 py-0.5 text-[10px] font-bold text-kb-primary">
                        WK
                      </span>
                    ) : null}
                    <p className="truncate text-[11px] text-kb-muted">
                      {[p.position, p.battingStyle].filter(Boolean).join(' · ') || 'Player'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            {subs.length > 0 ? (
              <div className="border-t border-kb-border bg-kb-surface/40 px-3.5 py-2 text-[11px] text-kb-muted">
                <strong className="text-kb-text">Substitutes:</strong>{' '}
                {subs.map((s) => s.name).join(', ')}
              </div>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}
