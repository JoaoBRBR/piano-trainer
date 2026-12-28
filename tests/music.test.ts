import { describe, expect, it } from 'vitest'
import { accidental, label, spell, targetPool, pickTarget } from '../src/lib/music'
import { summarize, weakestNotes, type Attempt } from '../src/lib/stats'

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

describe('targetPool', () => {
  const settings = { clef: 'both' as const, fifths: 2, ledger: true }
  it('applies the key signature', () => {
    const names = targetPool(settings, 36, 96).map((t) => label(t.pitch))
    expect(names).toContain('F♯4')
    expect(names).not.toContain('F4')
  })
  it('stays inside the keyboard range', () => {
    const pool = targetPool(settings, 48, 72)
    expect(pool.every((t) => t.pitch.midi >= 48 && t.pitch.midi <= 72)).toBe(true)
  })
  it('does not repeat the previous note', () => {
    const pool = targetPool(settings, 36, 96)
    expect(pickTarget(pool, pool[0], () => 0).pitch.midi).not.toBe(pool[0].pitch.midi)
  })
})

describe('stats', () => {
  const attempt = (note: string, correct: boolean, ms: number): Attempt => ({
    at: 0, source: 'midi', clef: 'treble', fifths: 0, target: 60, note, played: 60, correct, ms,
  })
  const attempts = [attempt('C4', true, 1000), attempt('D4', false, 500), attempt('C4', true, 60_000)]
  it('ignores idle time and wrong answers in the average', () => {
    expect(summarize(attempts).avgMs).toBe(1000)
  })
  it('lists the weakest note first', () => expect(weakestNotes(attempts)[0].note).toBe('D4'))
})
