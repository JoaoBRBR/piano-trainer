import { SvelteSet } from 'svelte/reactivity'
import { connectMidi, type MidiStatus } from './midi'
import { db } from './db'
import type { Attempt } from './stats'

export type Source = Attempt['source']
type Listener = (midi: number, on: boolean, time: number, source: Source) => void

/** Keys currently pressed, on the real keyboard or on screen. */
export const held = new SvelteSet<number>()

export const app = $state({
  midi: { state: 'ready', devices: [] } as MidiStatus,
  saveError: false,
  /** True during an exercise, when everything but the music is put away. */
  running: false,
})

const listeners = new Set<Listener>()

/** Calls the listener for every key press and release, until unsubscribed. */
export function listen(listener: Listener) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function emit(midi: number, on: boolean, time: number, source: Source) {
  if (on) held.add(midi)
  else held.delete(midi)
  listeners.forEach((l) => l(midi, on, time, source))
}

export const connect = () =>
  connectMidi(
    (n, on, t) => emit(n, on, t, 'midi'),
    (status) => {
      app.midi = status
      held.clear()
    },
  )

export function record(attempt: Omit<Attempt, 'at'>) {
  db.attempts.add({ ...attempt, at: Date.now() }).catch(() => (app.saveError = true))
}

export function loadSettings<T>(key: string, defaults: T): T {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
  } catch {
    return defaults
  }
}

export const saveSettings = (key: string, value: unknown) =>
  localStorage.setItem(key, JSON.stringify(value))
