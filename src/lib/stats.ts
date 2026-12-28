export type Mode = 'reading' | 'scales' | 'chords'

export interface Attempt {
  id?: number
  at: number
  source: 'midi' | 'screen'
  mode: Mode
  /** What was asked, such as "E4 treble", "F♯ minor" or "C major, 1st inversion". */
  item: string
  correct: boolean
  ms: number
}

/** Answers slower than this mean the player walked away, so they are not timed. */
const IDLE_MS = 60_000

export interface Summary {
  count: number
  accuracy: number
  avgMs: number | null
}

export function summarize(attempts: Attempt[]): Summary {
  const right = attempts.filter((a) => a.correct)
  const timed = right.filter((a) => a.ms < IDLE_MS)
  return {
    count: attempts.length,
    accuracy: attempts.length ? right.length / attempts.length : 0,
    avgMs: timed.length ? timed.reduce((sum, a) => sum + a.ms, 0) / timed.length : null,
  }
}

/** Items ordered from weakest to strongest: most mistakes first, then slowest. */
export function weakest(attempts: Attempt[], limit = 8): (Summary & { item: string })[] {
  const groups = new Map<string, Attempt[]>()
  for (const a of attempts) groups.set(a.item, [...(groups.get(a.item) ?? []), a])
  return [...groups]
    .map(([item, group]) => ({ item, ...summarize(group) }))
    .sort((a, b) => a.accuracy - b.accuracy || (b.avgMs ?? 0) - (a.avgMs ?? 0))
    .slice(0, limit)
}

export const percent = (x: number) => `${Math.round(x * 100)}%`
export const seconds = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(2)} s`)
