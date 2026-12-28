export type Clef = 'treble' | 'bass'
export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'

export interface Pitch {
  midi: number
  letter: Letter
  /** -1 flat, 0 natural, 1 sharp */
  alter: number
  octave: number
}

const LETTERS: Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const SHARP_ORDER: Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B']

/** Key signatures, by number of sharps (positive) or flats (negative). */
export const KEY_SIGNATURES = [
  { fifths: 0, name: 'C' },
  { fifths: 1, name: 'G' },
  { fifths: 2, name: 'D' },
  { fifths: 3, name: 'A' },
  { fifths: 4, name: 'E' },
  { fifths: 5, name: 'B' },
  { fifths: 6, name: 'F#' },
  { fifths: -1, name: 'F' },
  { fifths: -2, name: 'Bb' },
  { fifths: -3, name: 'Eb' },
  { fifths: -4, name: 'Ab' },
  { fifths: -5, name: 'Db' },
  { fifths: -6, name: 'Gb' },
]

export function keyName(fifths: number): string {
  return KEY_SIGNATURES.find((k) => k.fifths === fifths)?.name ?? 'C'
}

export function keyAlter(letter: Letter, fifths: number): number {
  if (fifths > 0) return SHARP_ORDER.indexOf(letter) < fifths ? 1 : 0
  if (fifths < 0) return SHARP_ORDER.indexOf(letter) >= 7 + fifths ? -1 : 0
  return 0
}

function pitch(letter: Letter, alter: number, octave: number): Pitch {
  return { midi: (octave + 1) * 12 + SEMITONES[letter] + alter, letter, alter, octave }
}

/** Spells a MIDI note the way it would be written in the given key. */
export function spell(midi: number, fifths: number): Pitch {
  const preferred = fifths < 0 ? -1 : 1
  const candidates: [Letter, number][] = [
    ...LETTERS.map((l): [Letter, number] => [l, keyAlter(l, fifths)]),
    ...LETTERS.map((l): [Letter, number] => [l, 0]),
    ...LETTERS.map((l): [Letter, number] => [l, preferred]),
  ]
  const [letter, alter] = candidates.find(([l, a]) => (SEMITONES[l] + a - midi) % 12 === 0)!
  // The octave follows the letter, so B#3 sounds like C4.
  return pitch(letter, alter, (midi - alter - SEMITONES[letter]) / 12 - 1)
}

export function label(p: Pitch): string {
  return `${p.letter}${p.alter === 1 ? '♯' : p.alter === -1 ? '♭' : ''}${p.octave}`
}

/** Accidental to draw next to the note, given the key signature. */
export function accidental(p: Pitch, fifths: number): '#' | 'b' | 'n' | null {
  if (p.alter === keyAlter(p.letter, fifths)) return null
  return p.alter === 1 ? '#' : p.alter === -1 ? 'b' : 'n'
}

export type ClefChoice = Clef | 'both'

// Lowest and highest written natural note (as MIDI numbers) per clef.
const RANGES: Record<Clef, { staff: [number, number]; ledger: [number, number] }> = {
  treble: { staff: [64, 77], ledger: [57, 84] }, // E4–F5, A3–C6
  bass: { staff: [43, 57], ledger: [36, 64] }, // G2–A3, C2–E4
}

export interface DrillSettings {
  clef: ClefChoice
  fifths: number
  ledger: boolean
}

export interface Target {
  pitch: Pitch
  clef: Clef
}

/** All notes the drill may ask for, limited to the keys the keyboard has. */
export function targetPool(s: DrillSettings, low: number, high: number): Target[] {
  const clefs: Clef[] = s.clef === 'both' ? ['treble', 'bass'] : [s.clef]
  return clefs.flatMap((clef) => {
    const [from, to] = RANGES[clef][s.ledger ? 'ledger' : 'staff']
    const targets: Target[] = []
    for (let octave = 1; octave <= 7; octave++) {
      for (const letter of LETTERS) {
        const natural = pitch(letter, 0, octave).midi
        const p = pitch(letter, keyAlter(letter, s.fifths), octave)
        if (natural >= from && natural <= to && p.midi >= low && p.midi <= high) {
          targets.push({ pitch: p, clef })
        }
      }
    }
    return targets
  })
}

/** Random target that differs from the previous one. */
export function pickTarget(pool: Target[], previous?: Target, random = Math.random): Target {
  const options = pool.filter((t) => t.pitch.midi !== previous?.pitch.midi)
  const from = options.length ? options : pool
  return from[Math.floor(random() * from.length)]
}
