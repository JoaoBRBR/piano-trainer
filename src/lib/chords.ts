import { above, noteName, pickWeighted, pitchClass, type Pitch, type Random } from './music'
import { rootFromName } from './scales'

interface ChordType {
  id: string
  suffix: string
  /** Each tone as [letters above the root, semitones above the root]. */
  tones: [number, number][]
}

const type = (id: string, suffix: string, tones: [number, number][]): ChordType => ({
  id, suffix, tones: [[0, 0], ...tones],
})

const TYPES = [
  type('major', '', [[2, 4], [4, 7]]),
  type('minor', 'm', [[2, 3], [4, 7]]),
  type('diminished', 'dim', [[2, 3], [4, 6]]),
  type('augmented', 'aug', [[2, 4], [4, 8]]),
  type('sus2', 'sus2', [[1, 2], [4, 7]]),
  type('sus4', 'sus4', [[3, 5], [4, 7]]),
  type('major 7th', 'maj7', [[2, 4], [4, 7], [6, 11]]),
  type('dominant 7th', '7', [[2, 4], [4, 7], [6, 10]]),
  type('minor 7th', 'm7', [[2, 3], [4, 7], [6, 10]]),
  type('half-diminished', 'm7♭5', [[2, 3], [4, 6], [6, 10]]),
  type('diminished 7th', 'dim7', [[2, 3], [4, 6], [6, 9]]),
]

export const CHORD_SETS = [
  { id: 'basic', name: 'Major and minor', types: TYPES.slice(0, 2) },
  { id: 'triads', name: 'All triads', types: TYPES.slice(0, 6) },
  { id: 'sevenths', name: 'Seventh chords', types: TYPES.slice(6) },
  { id: 'all', name: 'Everything', types: TYPES },
]

const NATURAL_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const ALL_ROOTS = [...NATURAL_ROOTS, 'Db', 'Eb', 'F#', 'Ab', 'Bb']
const INVERSIONS = ['root position', '1st inversion', '2nd inversion', '3rd inversion']

export interface Chord {
  symbol: string
  description: string
  inversion: number
  /** From the bass upwards. */
  notes: Pitch[]
}

export function makeChord(rootName: string, typeId: string, inversion: number): Chord {
  const t = TYPES.find((x) => x.id === typeId)!
  const root = rootFromName(rootName)
  const stacked = t.tones.map(([letters, semitones]) => above(root, letters, semitones))
  const raised = stacked.slice(0, inversion).map((p) => above(p, 7, 12))
  const notes = [...stacked.slice(inversion), ...raised]
  const slash = inversion ? `/${noteName(notes[0])}` : ''
  return {
    symbol: noteName(root) + t.suffix + slash,
    description: `${noteName(root)} ${t.id}, ${INVERSIONS[inversion]}`,
    inversion,
    notes,
  }
}

export interface ChordOptions {
  set: string
  inversions: boolean
  blackRoots: boolean
}

export function randomChord(
  o: ChordOptions,
  previous?: string,
  random: Random = Math.random,
  weight: (description: string) => number = () => 1,
): Chord {
  const set = CHORD_SETS.find((s) => s.id === o.set) ?? CHORD_SETS[0]
  const roots = o.blackRoots ? ALL_ROOTS : NATURAL_ROOTS
  const all = set.types.flatMap((t) =>
    roots.flatMap((root) =>
      (o.inversions ? t.tones.map((_, i) => i) : [0]).map((i) => makeChord(root, t.id, i)),
    ),
  )
  const others = all.filter((c) => c.description !== previous)
  return pickWeighted(others, (c) => weight(c.description), random)
}

/**
 * Judges the keys held down. Octaves and doubled notes do not matter,
 * but the lowest key must be the chord's bass note.
 */
export function judgeChord(chord: Chord, held: number[]): 'incomplete' | 'right' | 'wrong note' | 'wrong bass' {
  const wanted = new Set(chord.notes.map((p) => pitchClass(p.midi)))
  if (held.some((m) => !wanted.has(pitchClass(m)))) return 'wrong note'
  if (new Set(held.map(pitchClass)).size < wanted.size) return 'incomplete'
  return pitchClass(Math.min(...held)) === pitchClass(chord.notes[0].midi) ? 'right' : 'wrong bass'
}
