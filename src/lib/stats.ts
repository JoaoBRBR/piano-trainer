export type Mode = 'reading' | 'scales' | 'chords'

export interface Attempt {
  id?: number
  at: number
  source: 'midi' | 'screen'
  mode: Mode
  /** What was asked, such as "E4 treble", "F♯ minor" or "C major, 1st inversion". */
  item: string
  correct: boolean
  /** Reaction time, or null when playing in time. */
  ms: number | null
  /** How late the key was in time mode. Negative means early. */
  offset?: number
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
  const timed = right.filter((a): a is Attempt & { ms: number } => a.ms !== null && a.ms < IDLE_MS)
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

/** Average distance from the beat, and whether the player tends to rush or drag. */
export function timing(attempts: Attempt[]) {
  const offsets = attempts.flatMap((a) => (a.offset === undefined ? [] : [a.offset]))
  if (!offsets.length) return null
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length
  return { off: Math.round(mean(offsets.map(Math.abs))), lean: Math.round(mean(offsets)) }
}

export const percent = (x: number) => `${Math.round(x * 100)}%`
export const seconds = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(2)} s`)
