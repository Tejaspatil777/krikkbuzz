export type Bucket = '0-5' | '6-10' | '11+'
const ORDER: Bucket[] = ['0-5', '6-10', '11+']

export const overs = (legal: number) => `${Math.floor(legal / 6)}.${legal % 6}`

export const runRate = (runs: number, legal: number) =>
  legal === 0 ? 0 : Math.round((runs * 600) / legal) / 100

export const bucketOf = (runs: number): Bucket =>
  runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+'

export function points(pick: Bucket, runs: number) {
  const gap = Math.abs(ORDER.indexOf(pick) - ORDER.indexOf(bucketOf(runs)))
  return gap === 0 ? 10 : gap === 1 ? 3 : 0
}
