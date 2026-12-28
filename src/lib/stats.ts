export interface Attempt {
  id?: number
  at: number
  source: 'midi' | 'screen'
  clef: 'treble' | 'bass'
  fifths: number
  target: number
  note: string
  played: number
  correct: boolean
  ms: number
}

/** Answers slower than this mean the player walked away, so they are not timed. */
const IDLE_MS = 30_000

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

export interface NoteStat extends Summary {
  note: string
  clef: 'treble' | 'bass'
}

/** Notes ordered from weakest to strongest: most mistakes first, then slowest. */
export function weakestNotes(attempts: Attempt[], limit = 8): NoteStat[] {
  const groups = new Map<string, Attempt[]>()
  for (const a of attempts) {
    const key = `${a.clef} ${a.note}`
    groups.set(key, [...(groups.get(key) ?? []), a])
  }
  return [...groups.values()]
    .map((g) => ({ note: g[0].note, clef: g[0].clef, ...summarize(g) }))
    .sort((a, b) => a.accuracy - b.accuracy || (b.avgMs ?? 0) - (a.avgMs ?? 0))
    .slice(0, limit)
}
