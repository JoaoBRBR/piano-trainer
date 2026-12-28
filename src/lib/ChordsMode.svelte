<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { CHORD_SETS, judgeChord, randomChord, type Chord } from './chords'
  import type { ChordStage, Outcome } from './coach'
  import { app, held, listen, loadSettings, record, saveSettings, type Source } from './input.svelte'
  import { noteName } from './music'
  import Staff, { type StaffBar } from './Staff.svelte'

  /** A round chosen by the coach, instead of the player's own settings. */
  export interface GuidedChords {
    stage: ChordStage
    count: number
    weight: (item: string) => number
    done: (outcomes: Outcome[], stopped?: boolean) => void
  }

  let { guided }: { guided?: GuidedChords } = $props()
  // The coach's round is fixed for as long as this screen lives.
  const coach = untrack(() => guided)

  const defaults = {
    set: 'basic',
    inversions: false,
    blackRoots: false,
    prompt: 'both' as 'name' | 'staff' | 'both',
  }
  const settings = $state(
    untrack(() =>
      guided
        ? { ...defaults, ...guided.stage, prompt: 'staff' as 'name' | 'staff' | 'both' }
        : loadSettings('chords', defaults),
    ),
  )
  $effect(() => {
    if (!coach) saveSettings('chords', settings)
  })

  let chord = $state<Chord | null>(null)
  let solved = $state(false)
  let failed = $state(false)
  let outcomes: Outcome[] = []
  let count = $state(0)
  let tries = 0
  /** Set after a mistake until the hand lifts, so it counts once. */
  let slipped = false
  let revealed = $state(false)
  let message = $state('')
  let shownAt = 0
  let timer: number | undefined

  function next() {
    clearTimeout(timer)
    if (coach && count >= coach.count) return coach.done(outcomes)
    tries = 0
    slipped = false
    chord = randomChord(settings, chord?.description, Math.random, coach?.weight)
    solved = false
    failed = false
    revealed = false
    message = ''
    requestAnimationFrame(() => (shownAt = performance.now()))
  }

  function stop() {
    clearTimeout(timer)
    chord = null
  }

  function change(on: boolean, time: number, source: Source) {
    if (!held.size) slipped = false
    if (!chord) return
    if (solved) {
      // Wait for the hand to lift, so old keys don't count for the next chord.
      clearTimeout(timer)
      if (!held.size) timer = window.setTimeout(next, 500)
      return
    }
    if (!on) return
    const result = judgeChord(chord, [...held])
    if (result === 'right') {
      solved = true
      message = 'Right! Let go of the keys.'
      const outcome = { mode: 'chords' as const, item: chord.description, correct: !failed, ms: time - shownAt }
      record({ ...outcome, source })
      outcomes.push({ ...outcome, pitches: chord.notes, clef: 'treble' })
      count++
    } else if (result !== 'incomplete') {
      failed = true
      message = result === 'wrong bass' ? 'Right notes, but wrong lowest note.' : 'That has a wrong note.'
      if (!slipped) tries++
      slipped = true
      // After a few tries, give the answer so nobody stays stuck.
      if (tries >= 3) {
        revealed = true
        message = `It is ${chord.symbol}: ${chord.notes.map(noteName).join(' ')}`
      }
    }
  }

  function leave() {
    if (coach) coach.done(outcomes, true)
    else stop()
  }

  $effect(() => {
    app.running = chord !== null
    return () => void (app.running = false)
  })

  onMount(() => {
    if (coach) next()
    const unlisten = listen((_, on, time, source) => change(on, time, source))
    return () => {
      unlisten()
      clearTimeout(timer)
    }
  })

  const bars = $derived.by((): StaffBar[] => {
    if (!chord || (settings.prompt === 'name' && !revealed && !solved)) return []
    const color = solved ? '#1a8f3c' : undefined
    return [{ treble: [{ duration: 'w', notes: chord.notes.map((pitch) => ({ pitch, color })) }] }]
  })

  const showName = $derived(settings.prompt !== 'staff' || revealed || solved)
</script>

{#if !chord && !coach}
<div class="controls" onchange={stop}>
  <label>Chords
    <select bind:value={settings.set}>
      {#each CHORD_SETS as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
    </select>
  </label>
  <label>Show
    <select bind:value={settings.prompt}>
      <option value="name">Name only</option>
      <option value="staff">Notes only</option>
      <option value="both">Name and notes</option>
    </select>
  </label>
  <label><input type="checkbox" bind:checked={settings.inversions} /> Inversions</label>
  <label><input type="checkbox" bind:checked={settings.blackRoots} /> Sharp and flat roots</label>
</div>
{/if}

<p class="hint">
  {#if !chord}
    <button class="primary" onclick={next}>Start</button> Hold all the notes together, in any octave.
  {:else}
    {#if showName}<strong class="chord">{chord.symbol}</strong> {chord.description}{:else}Play this chord{/if}
    {#if message}· {message}{/if}
    {#if coach}· {Math.min(count + 1, coach.count)} of {coach.count}{/if}
    <button onclick={leave}>Stop</button>
  {/if}
</p>

<Staff {bars} />
