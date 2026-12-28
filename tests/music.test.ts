import { describe, expect, it } from 'vitest'
import { judgeChord, makeChord, randomChord } from '../src/lib/chords'
import { accidental, label, noteName, spell } from '../src/lib/music'
import { BEATS, LEVELS, makePhrase, steps } from '../src/lib/reading'
import { makeScale, randomScale } from '../src/lib/scales'
import { summarize, weakest, type Attempt } from '../src/lib/stats'

describe('spell', () => {
  it('names middle C', () => expect(label(spell(60, 0))).toBe('C4'))
  it('uses sharps or flats to match the key', () => {
    expect(label(spell(66, 1))).toBe('F♯4')
    expect(label(spell(70, -1))).toBe('B♭4')
  })
  it('keeps the octave of the written letter', () => {
    expect(label(spell(65, 6))).toBe('E♯4')
    expect(label(spell(59, -6))).toBe('C♭4')
  })
  it('shows a natural when the key alters that letter', () => {
    expect(accidental(spell(65, 1), 1)).toBe('n')
    expect(accidental(spell(66, 1), 1)).toBeNull()
  })
})

describe('reading phrases', () => {
  const base = { clef: 'both' as const, fifths: 0, low: 36, high: 96 }

  it('starts with one long note per hand in each bar', () => {
    const phrase = makePhrase({ ...base, level: 1 })
    expect(phrase).toHaveLength(4)
    for (const bar of phrase) {
      expect(bar.treble).toHaveLength(1)
      expect(bar.bass![0].duration).toBe('w')
    }
    expect(steps(phrase).every((s) => s.notes.length === 2)).toBe(true)
  })

  it('fills every bar at every level and key, inside the keyboard', () => {
    for (const level of LEVELS) {
      for (let fifths = -6; fifths <= 6; fifths++) {
        for (const bar of makePhrase({ ...base, level: level.id, fifths })) {
          for (const hand of [bar.treble!, bar.bass!]) {
            expect(hand.reduce((sum, e) => sum + BEATS[e.duration], 0)).toBe(4)
            expect(hand.every((e) => e.notes[0].midi >= 36 && e.notes[0].midi <= 96)).toBe(true)
          }
        }
      }
    }
  })

  it('only writes the chosen clef', () => {
    expect(makePhrase({ ...base, level: 3, clef: 'bass' }).every((b) => !b.treble)).toBe(true)
  })

  it('starts the five-finger position on the tonic', () => {
    const [first] = makePhrase({ ...base, level: 1, fifths: 1 }, () => 0)
    expect(label(first.treble![0].notes[0])).toBe('G4')
  })
})

describe('scales', () => {
  const names = (...args: Parameters<typeof makeScale>) => makeScale(...args).notes.map(noteName).join(' ')

  it('spells major and minor scales', () => {
    expect(names(0, 'major', 'natural', false)).toBe('C D E F G A B C')
    expect(names(3, 'minor', 'natural', false)).toBe('F♯ G♯ A B C♯ D E F♯')
    expect(names(5, 'minor', 'harmonic', false)).toBe('G♯ A♯ B C♯ D♯ E F𝄪 G♯')
  })
  it('comes down melodic minor as natural minor', () => {
    expect(names(0, 'minor', 'melodic', true)).toBe('A B C D E F♯ G♯ A G F E D C B A')
  })
  it('respects the limit on sharps and flats', () => {
    const o = { qualities: ['major' as const], minor: 'natural' as const, upAndDown: false, maxAccidentals: 1 }
    for (const r of [0, 0.5, 0.99]) expect(Math.abs(randomScale(o, undefined, () => r).fifths)).toBeLessThanOrEqual(1)
  })
})

describe('chords', () => {
  const c = makeChord('C', 'major', 1)
  it('builds inversions from the bass up', () => {
    expect(c.symbol).toBe('C/E')
    expect(c.notes.map(label)).toEqual(['E4', 'G4', 'C5'])
  })
  it('accepts any octave with the right bass', () => {
    expect(judgeChord(c, [52, 60, 67, 72])).toBe('right')
  })
  it('rejects a wrong bass or a wrong note', () => {
    expect(judgeChord(c, [60, 64, 67])).toBe('wrong bass')
    expect(judgeChord(c, [64, 66])).toBe('wrong note')
    expect(judgeChord(c, [64, 67])).toBe('incomplete')
  })
  it('keeps root position when inversions are off', () => {
    const chord = randomChord({ set: 'all', inversions: false, blackRoots: true })
    expect(chord.inversion).toBe(0)
  })
})

describe('stats', () => {
  const attempt = (item: string, correct: boolean, ms: number): Attempt => ({
    at: 0, source: 'midi', mode: 'reading', item, correct, ms,
  })
  const attempts = [attempt('C4', true, 1000), attempt('D4', false, 500), attempt('C4', true, 90_000)]
  it('ignores idle time and wrong answers in the average', () => {
    expect(summarize(attempts).avgMs).toBe(1000)
  })
  it('lists the weakest item first', () => expect(weakest(attempts)[0].item).toBe('D4'))
})
