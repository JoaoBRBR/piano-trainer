import { pick, type Pitch, type Random } from './music'
import type { MinorType } from './scales'
import type { Attempt, Mode } from './stats'

/** What happened to one note or chord in a round. */
export interface Outcome {
  mode: Mode
  item: string
  correct: boolean
  ms: number | null
  pitches: Pitch[]
  clef: 'treble' | 'bass'
}

export interface ReadingStage {
  level: number
  fifths: number
}

export interface ChordStage {
  set: string
  inversions: boolean
  blackRoots: boolean
}

export interface ScaleStage {
  kind: 'major' | 'minor' | 'both'
  minor: MinorType
  maxAccidentals: number
  upAndDown: boolean
  prompt: 'name' | 'mixed'
}

/** Each step is a little harder than the one before. */
const READING: { level: number; keys: number[] }[] = [
  { level: 1, keys: [0] },
  { level: 1, keys: [1, -1] },
  { level: 2, keys: [0] },
  { level: 2, keys: [1, -1] },
  { level: 3, keys: [0] },
  { level: 3, keys: [1, -1] },
  { level: 3, keys: [2, -2] },
  { level: 4, keys: [0, 1, -1] },
  { level: 4, keys: [2, -2] },
  { level: 4, keys: [3, -3, 4, -4] },
]

const chords = (set: string, inversions: boolean, blackRoots: boolean): ChordStage => ({ set, inversions, blackRoots })

const CHORDS = [
  chords('basic', false, false),
  chords('basic', true, false),
  chords('basic', true, true),
  chords('triads', false, false),
  chords('triads', true, true),
  chords('sevenths', false, false),
  chords('sevenths', true, true),
  chords('all', true, true),
]

const scales = (
  kind: ScaleStage['kind'], maxAccidentals: number, minor: MinorType = 'natural', upAndDown = false,
  prompt: ScaleStage['prompt'] = 'name',
): ScaleStage => ({ kind, maxAccidentals, minor, upAndDown, prompt })

const SCALES = [
  scales('major', 1),
  scales('major', 2),
  scales('major', 2, 'natural', true),
  scales('both', 2),
  scales('both', 3, 'natural', true, 'mixed'),
  scales('minor', 3, 'harmonic', true),
  scales('minor', 4, 'melodic', true),
  scales('both', 6, 'harmonic', true, 'mixed'),
]

export const STAGES = { reading: READING.length, chords: CHORDS.length, scales: SCALES.length }

export const scaleStage = (step: number) => SCALES[step - 1]

export function readingStage(step: number, random: Random = Math.random): ReadingStage {
  const { level, keys } = READING[step - 1]
  return { level, fifths: pick(keys, random) }
}

export const chordStage = (step: number) => CHORDS[step - 1]

export type Difficulty = 'auto' | 'easy' | 'medium' | 'hard'

/** The step to play: the player's own progress, unless a difficulty was chosen. */
export function stepFor(difficulty: Difficulty, progress: number, top: number) {
  if (difficulty === 'auto') return Math.min(progress, top)
  return { easy: 1, medium: Math.ceil(top / 2), hard: top - 1 }[difficulty]
}

/** Too few answers say little, so they never move the step. */
const ENOUGH: Record<Mode, number> = { reading: 8, chords: 8, scales: 4 }

/** Up after a clean round, down after a hard one. Chords also have to be quick. */
export function nextStep(step: number, outcomes: Outcome[], top: number) {
  if (!outcomes.length || outcomes.length < ENOUGH[outcomes[0].mode]) return step
  const right = outcomes.filter((o) => o.correct)
  const accuracy = right.length / outcomes.length
  const times = right.flatMap((o) => (o.ms === null ? [] : [o.ms]))
  const average = times.reduce((sum, t) => sum + t, 0) / (times.length || 1)
  const quick = outcomes[0].mode !== 'chords' || average <= 6000
  // With only four scales, one slip still counts as a good round.
  if (accuracy >= (outcomes[0].mode === 'scales' ? 0.75 : 0.85) && quick) return Math.min(step + 1, top)
  return accuracy < 0.6 ? Math.max(step - 1, 1) : step
}

/** Only recent answers count, so a mistake is forgotten once it is fixed. */
const RECENT = 8

/** How often to ask for each item: more for those often missed or slow. */
export function weights(attempts: Attempt[]) {
  const recent = new Map<string, Attempt[]>()
  for (const a of attempts) recent.set(a.item, [...(recent.get(a.item) ?? []), a].slice(-RECENT))
  const speed = (list: Attempt[]) => {
    const times = list.flatMap((a) => (a.correct && a.ms !== null && a.ms < 60_000 ? [a.ms] : []))
    return times.length ? times.reduce((sum, t) => sum + t, 0) / times.length : null
  }
  const usual = speed([...recent.values()].flat())

  return (item: string) => {
    const list = recent.get(item)
    if (!list) return 1.5 // Something new is worth a little more than something known.
    const missed = list.filter((a) => !a.correct).length / list.length
    const own = speed(list)
    const slow = usual && own ? Math.min(Math.max(own / usual - 1, 0), 1) : 0
    return 1 + 5 * missed + 2 * slow
  }
}
