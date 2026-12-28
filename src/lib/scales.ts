import { above, keyName, noteName, pickWeighted, pitch, type Letter, type Pitch, type Random } from './music'

export type Quality = 'major' | 'minor'
export type MinorType = 'natural' | 'harmonic' | 'melodic'

const STEPS = {
  major: [0, 2, 4, 5, 7, 9, 11, 12],
  natural: [0, 2, 3, 5, 7, 8, 10, 12],
  harmonic: [0, 2, 3, 5, 7, 8, 11, 12],
  melodic: [0, 2, 3, 5, 7, 9, 11, 12],
}

export interface Scale {
  name: string
  quality: Quality
  /** Key signature that belongs to this scale. */
  fifths: number
  notes: Pitch[]
}

/** Parses names such as C, F# or Bb. */
export function rootFromName(name: string, octave = 4): Pitch {
  return pitch(name[0] as Letter, name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0, octave)
}

const MINOR_TONICS: Record<number, string> = {
  [-6]: 'Eb', [-5]: 'Bb', [-4]: 'F', [-3]: 'C', [-2]: 'G', [-1]: 'D',
  0: 'A', 1: 'E', 2: 'B', 3: 'F#', 4: 'C#', 5: 'G#', 6: 'D#',
}

export function makeScale(fifths: number, quality: Quality, minor: MinorType, upAndDown: boolean): Scale {
  const root = rootFromName(quality === 'major' ? keyName(fifths) : MINOR_TONICS[fifths])
  const build = (steps: number[]) => steps.map((semitones, degree) => above(root, degree, semitones))
  const up = build(STEPS[quality === 'major' ? 'major' : minor])
  // Melodic minor comes down as the natural minor.
  const down = quality === 'minor' && minor === 'melodic' ? build(STEPS.natural) : up
  const notes = upAndDown ? [...up, ...down.slice(0, -1).reverse()] : up
  const type = quality === 'minor' && minor !== 'natural' ? `${minor} ` : ''
  return { name: `${noteName(root)} ${type}${quality}`, quality, fifths, notes }
}

export interface ScaleOptions {
  qualities: Quality[]
  minor: MinorType
  upAndDown: boolean
  /** Largest number of sharps or flats in the key signature. */
  maxAccidentals: number
}

export function randomScale(
  o: ScaleOptions,
  previous?: string,
  random: Random = Math.random,
  weight: (name: string) => number = () => 1,
): Scale {
  const all = o.qualities.flatMap((quality) =>
    Array.from({ length: o.maxAccidentals * 2 + 1 }, (_, i) =>
      makeScale(i - o.maxAccidentals, quality, o.minor, o.upAndDown),
    ),
  )
  const others = all.filter((s) => s.name !== previous)
  return pickWeighted(others.length ? others : all, (s) => weight(s.name), random)
}
