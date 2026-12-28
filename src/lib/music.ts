export type Clef = 'treble' | 'bass'
export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'

export interface Pitch {
  midi: number
  letter: Letter
  /** -2 double flat, -1 flat, 0 natural, 1 sharp, 2 double sharp */
  alter: number
  octave: number
}

export const LETTERS: Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
export const SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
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

export function pitch(letter: Letter, alter: number, octave: number): Pitch {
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

const SIGNS: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' }

/** Note name without the octave, such as F♯. */
export function noteName(p: Pitch): string {
  return p.letter + SIGNS[p.alter]
}

export function label(p: Pitch): string {
  return noteName(p) + p.octave
}

/** Accidental to draw next to the note, given the key signature. */
export function accidental(p: Pitch, fifths: number): 'bb' | 'b' | 'n' | '#' | '##' | null {
  if (p.alter === keyAlter(p.letter, fifths)) return null
  return ({ [-2]: 'bb', [-1]: 'b', 0: 'n', 1: '#', 2: '##' } as const)[p.alter as -2 | -1 | 0 | 1 | 2]
}

/** The note a number of letters and semitones above a root, spelled correctly. */
export function above(root: Pitch, letters: number, semitones: number): Pitch {
  const index = LETTERS.indexOf(root.letter) + letters
  const letter = LETTERS[index % 7]
  const octave = root.octave + Math.floor(index / 7)
  const alter = root.midi + semitones - pitch(letter, 0, octave).midi
  return pitch(letter, alter, octave)
}

export const pitchClass = (midi: number) => ((midi % 12) + 12) % 12

export type Random = () => number

export function pick<T>(items: T[], random: Random = Math.random): T {
  return items[Math.floor(random() * items.length)]
}

/** Picks more often the items with a larger weight. */
export function pickWeighted<T>(items: T[], weight: (item: T) => number, random: Random = Math.random): T {
  const weights = items.map(weight)
  let left = random() * weights.reduce((sum, w) => sum + w, 0)
  return items[weights.findIndex((w) => (left -= w) < 0)] ?? items[items.length - 1]
}
