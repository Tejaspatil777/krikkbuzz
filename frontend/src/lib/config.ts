export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '')
export const GOOGLE_CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '').trim()
export const DEFAULT_MATCH_ID = 'demo'

export function getWsUrl(matchId: string, lastSeq: number): string {
  const base = API_URL || (typeof window !== 'undefined' ? window.location.origin : '')
  return base.replace(/^http/, 'ws') + `/ws?matchId=${encodeURIComponent(matchId)}&since=` + lastSeq
}
