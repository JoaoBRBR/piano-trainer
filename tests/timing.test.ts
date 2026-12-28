import { describe, expect, it } from 'vitest'
import { label } from '../src/lib/music'
import { makePhrase, steps } from '../src/lib/reading'
import { findHit, hitWindow, nextLevel } from '../src/lib/timing'

const options = { level: 1, clef: 'treble' as const, fifths: 0, low: 36, high: 96 }
const moments = steps(makePhrase(options, () => 0))
const midi = moments[0].notes[0].pitch.midi

describe('keeping time', () => {
  it('counts beats across bars', () => expect(moments.map((s) => s.beat)).toEqual([0, 4, 8, 12]))
  it('accepts a key close to the beat', () => {
    expect(findHit(moments, () => false, 0.2, midi, 0.4)?.step).toBe(0)
  })
  it('rejects a key that is too late, wrong or already played', () => {
    expect(findHit(moments, () => false, 1, midi, 0.4)).toBeNull()
    expect(findHit(moments, () => false, 0, midi + 1, 0.4)).toBeNull()
    expect(findHit(moments, () => true, 0, midi, 0.4)).toBeNull()
  })
  it('never lets the window swallow the next quarter note', () => expect(hitWindow(200)).toBeLessThan(0.5))
  it('levels up only after playing well', () => {
    expect(nextLevel(1, 8, 10, 4)).toBe(2)
    expect(nextLevel(1, 7, 10, 4)).toBe(1)
    expect(nextLevel(4, 10, 10, 4)).toBe(4)
  })
  it('continues a phrase without jumping', () => {
    const first = makePhrase(options, () => 0)
    const [next] = makePhrase({ ...options, after: first[3] }, () => 0)
    expect(label(next.treble![0].notes[0])).not.toBe(label(first[3].treble![0].notes[0]))
  })
})
