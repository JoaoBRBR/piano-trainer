import { describe, expect, it } from 'vitest'
import { chordStage, nextStep, readingStage, scaleStage, STAGES, stepFor, weights, type Outcome } from '../src/lib/coach'
import { label, pickWeighted } from '../src/lib/music'
import { makePhrase } from '../src/lib/reading'
import type { Attempt } from '../src/lib/stats'

const attempt = (item: string, correct: boolean, ms = 1000): Attempt => ({
  at: 0, source: 'midi', mode: 'reading', item, correct, ms,
})
const round = (right: number, ms = 1000, mode: 'reading' | 'chords' = 'reading'): Outcome[] =>
  Array.from({ length: 10 }, (_, i) => ({ mode, item: 'x', correct: i < right, ms, pitches: [], clef: 'treble' }))

describe('coach', () => {
  it('has a setting for every step', () => {
    for (let s = 1; s <= STAGES.reading; s++) expect(readingStage(s).level).toBeGreaterThan(0)
    for (let s = 1; s <= STAGES.chords; s++) expect(chordStage(s).set).toBeTruthy()
  })
  it('moves scales up after four, allowing one slip', () => {
    for (let s = 1; s <= STAGES.scales; s++) expect(scaleStage(s).kind).toBeTruthy()
    const four = round(10).slice(0, 4).map((o, i) => ({ ...o, mode: 'scales' as const, correct: i < 3 }))
    expect(nextStep(1, four, STAGES.scales)).toBe(2)
  })
  it('moves up, stays or moves down', () => {
    expect(nextStep(3, round(9), 10)).toBe(4)
    expect(nextStep(3, round(7), 10)).toBe(3)
    expect(nextStep(3, round(4), 10)).toBe(2)
    expect(nextStep(3, round(9).slice(0, 3), 10)).toBe(3)
  })
  it('wants chords to be quick before moving up', () => {
    expect(nextStep(1, round(10, 9000, 'chords'), 8)).toBe(1)
  })
  it('uses progress only on automatic difficulty', () => {
    expect(stepFor('auto', 4, 10)).toBe(4)
    expect(stepFor('easy', 4, 10)).toBe(1)
  })
  it('asks more for what was missed or slow, and forgets fixed mistakes', () => {
    const weight = weights([attempt('a', false), attempt('b', true), attempt('c', true, 4000)])
    expect(weight('a')).toBeGreaterThan(weight('b'))
    expect(weight('c')).toBeGreaterThan(weight('b'))
    const fixed = weights([attempt('a', false), ...Array.from({ length: 8 }, () => attempt('a', true))])
    expect(fixed('a')).toBe(1)
  })
  it('picks by weight', () => {
    expect(pickWeighted(['a', 'b'], (x) => (x === 'b' ? 9 : 1), () => 0.5)).toBe('b')
  })
  it('puts a weak note into phrases more often', () => {
    const count = (weight?: (item: string) => number) => {
      let seed = 1
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      const phrase = makePhrase({ level: 2, clef: 'treble', fifths: 0, low: 36, high: 96, bars: 200, weight }, random)
      return phrase.flatMap((b) => b.treble!).filter((e) => label(e.notes[0]) === 'F4').length
    }
    expect(count((item) => (item === 'F4 treble' ? 8 : 1))).toBeGreaterThan(count() * 1.5)
  })
})
