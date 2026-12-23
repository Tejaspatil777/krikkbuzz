const IST_ZONE = 'Asia/Kolkata'

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return 'TBA'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'TBA'
  const datePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_ZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d)
  return `${datePart}, ${timePart} IST`
}

export function formatIstDate(iso: string | null | undefined): string {
  if (!iso) return 'Date TBA'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Date TBA'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

export function formatCountdown(
  iso: string | null | undefined,
  nowMs: number = Date.now(),
): string | null {
  if (!iso) return null
  const targetMs = Date.parse(iso)
  if (!Number.isFinite(targetMs)) return null
  const diff = targetMs - nowMs
  if (diff <= 0) return 'Starting soon'

  const totalMinutes = Math.floor(diff / 60_000)
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60

  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${Math.max(1, minutes)}m`
}
