import { keyAlter, label, LETTERS, pick, pickWeighted, pitch, type Clef, type Pitch, type Random } from './music'

export type ClefChoice = Clef | 'both'
export type Duration = 'w' | 'h' | 'q'

export const BEATS: Record<Duration, number> = { w: 4, h: 2, q: 1 }

export interface ScoreEvent {
  duration: Duration
  notes: Pitch[]
}

export type Bar = Partial<Record<Clef, ScoreEvent[]>>

interface HandRule {
  /** Note lengths allowed for this hand. Each bar uses one of them. */
  durations: Duration[]
  /** Range in scale steps from the home note (the tonic near C4 or C3). */
  from: number
  to: number
  /** Largest jump between neighbouring notes, in scale steps. */
  leap: number
}

export interface Level {
  id: number
  name: string
  description: string
  hands: Record<Clef, HandRule>
}

export const LEVELS: Level[] = [
  {
    id: 1,
    name: '1 · Long notes',
    description: 'One whole note per hand in each bar, five-finger position, small steps.',
    hands: {
      treble: { durations: ['w'], from: 0, to: 4, leap: 1 },
      bass: { durations: ['w'], from: 0, to: 4, leap: 1 },
    },
  },
  {
    id: 2,
    name: '2 · Half notes',
    description: 'Half notes, a wider position and some skips.',
    hands: {
      treble: { durations: ['h'], from: 0, to: 7, leap: 2 },
      bass: { durations: ['w', 'h'], from: -3, to: 4, leap: 2 },
    },
  },
  {
    id: 3,
    name: '3 · Quarter notes',
    description: 'Moving right hand over held left-hand notes, across the whole staff.',
    hands: {
      treble: { durations: ['h', 'q'], from: 0, to: 10, leap: 4 },
      bass: { durations: ['w', 'h'], from: -4, to: 5, leap: 4 },
    },
  },
  {
    id: 4,
    name: '4 · Wide range',
    description: 'Ledger lines, big jumps and quick notes in both hands.',
    hands: {
      treble: { durations: ['q'], from: -2, to: 14, leap: 7 },
      bass: { durations: ['h', 'q'], from: -7, to: 7, leap: 7 },
    },
  },
]

const HOME_OCTAVE: Record<Clef, number> = { treble: 4, bass: 3 }

/** Tonic of the major key, as an index into LETTERS. */
const tonicIndex = (fifths: number) => (((fifths * 4) % 7) + 7) % 7

function ladder(clef: Clef, fifths: number, rule: HandRule, low: number, high: number): Pitch[] {
  const home = HOME_OCTAVE[clef] * 7 + tonicIndex(fifths)
  const notes: Pitch[] = []
  for (let step = home + rule.from; step <= home + rule.to; step++) {
    const letter = LETTERS[((step % 7) + 7) % 7]
    const p = pitch(letter, keyAlter(letter, fifths), Math.floor(step / 7))
    if (p.midi >= low && p.midi <= high) notes.push(p)
  }
  return notes
}

export interface PhraseOptions {
  level: number
  clef: ClefChoice
  fifths: number
  low: number
  high: number
  bars?: number
  /** Bar the phrase continues from, so the hands don't jump. */
  after?: Bar
  /** How much to favour a note, such as "E4 treble". */
  weight?: (item: string) => number
}

export function makePhrase(o: PhraseOptions, random: Random = Math.random): Bar[] {
  const level = LEVELS.find((l) => l.id === o.level) ?? LEVELS[0]
  const clefs: Clef[] = o.clef === 'both' ? ['treble', 'bass'] : [o.clef]
  const hands = clefs.map((clef) => {
    const rule = level.hands[clef]
    const notes = ladder(clef, o.fifths, rule, o.low, o.high)
    const last = o.after?.[clef]?.at(-1)?.notes[0]
    return { clef, rule, notes, at: notes.findIndex((n) => n.midi === last?.midi) }
  })

  return Array.from({ length: o.bars ?? 4 }, () => {
    const bar: Bar = {}
    for (const hand of hands) {
      if (!hand.notes.length) continue
      const duration = pick(hand.rule.durations, random)
      bar[hand.clef] = Array.from({ length: 4 / BEATS[duration] }, () => {
        const options = hand.notes
          .map((_, i) => i)
          .filter((i) => hand.at < 0 || (i !== hand.at && Math.abs(i - hand.at) <= hand.rule.leap))
        const weight = (i: number) => o.weight?.(`${label(hand.notes[i])} ${hand.clef}`) ?? 1
        hand.at = options.length ? pickWeighted(options, weight, random) : 0
        return { duration, notes: [hand.notes[hand.at]] }
      })
    }
    return bar
  })
}

export interface Step {
  /** Beats from the start of the phrase. */
  beat: number
  notes: { pitch: Pitch; clef: Clef; bar: number; index: number }[]
}

/** The moments where something has to be pressed, in playing order. */
export function steps(phrase: Bar[]): Step[] {
  return phrase.flatMap((bar, barNumber) => {
    const onsets = new Map<number, Step>()
    for (const clef of ['treble', 'bass'] as const) {
      let beat = 0
      bar[clef]?.forEach((event, index) => {
        const step = onsets.get(beat) ?? { beat: barNumber * 4 + beat, notes: [] }
        step.notes.push(...event.notes.map((p) => ({ pitch: p, clef, bar: barNumber, index })))
        onsets.set(beat, step)
        beat += BEATS[event.duration]
      })
    }
    return [...onsets.entries()].sort((a, b) => a[0] - b[0]).map(([, step]) => step)
  })
}
