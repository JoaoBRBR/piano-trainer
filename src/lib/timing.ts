import type { Step } from './reading'

/** How far from the beat a key may be and still count, in beats. */
export function hitWindow(bpm: number) {
  return Math.min((0.3 * bpm) / 60, 0.45)
}

/** The waiting note with this pitch that is closest to the given beat, if close enough. */
export function findHit(steps: Step[], isDone: (step: number, clef: string) => boolean, beat: number, midi: number, window: number) {
  let best: { step: number; clef: 'treble' | 'bass'; distance: number } | null = null
  for (let step = 0; step < steps.length; step++) {
    const distance = Math.abs(steps[step].beat - beat)
    if (distance > window || (best && distance >= best.distance)) continue
    const note = steps[step].notes.find((n) => n.pitch.midi === midi && !isDone(step, n.clef))
    if (note) best = { step, clef: note.clef, distance }
  }
  return best
}

/** Endless mode moves up a level when most of a block was right. */
export function nextLevel(level: number, right: number, all: number, top: number) {
  return all && right / all >= 0.8 ? Math.min(level + 1, top) : level
}
