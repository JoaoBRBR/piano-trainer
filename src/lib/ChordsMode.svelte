<script lang="ts">
  import { onMount } from 'svelte'
  import { CHORD_SETS, judgeChord, randomChord, type Chord } from './chords'
  import { held, listen, loadSettings, record, saveSettings, type Source } from './input.svelte'
  import Staff, { type StaffBar } from './Staff.svelte'

  const settings = $state(
    loadSettings('chords', {
      set: 'basic',
      inversions: false,
      blackRoots: false,
      prompt: 'both' as 'name' | 'staff' | 'both',
    }),
  )
  $effect(() => saveSettings('chords', settings))

  let chord = $state<Chord | null>(null)
  let solved = $state(false)
  let failed = $state(false)
  let revealed = $state(false)
  let message = $state('')
  let shownAt = 0
  let timer: number | undefined

  function next() {
    clearTimeout(timer)
    chord = randomChord(settings, chord?.description)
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
      record({ source, mode: 'chords', item: chord.description, correct: !failed, ms: time - shownAt })
    } else if (result !== 'incomplete') {
      failed = true
      message = result === 'wrong bass' ? 'Right notes, but wrong lowest note.' : 'That has a wrong note.'
    }
  }

  onMount(() => {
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

<p class="hint">
  {#if !chord}
    <button class="primary" onclick={next}>Start</button> Hold all the notes together, in any octave.
  {:else}
    {#if showName}<strong class="chord">{chord.symbol}</strong> {chord.description}{:else}Play this chord{/if}
    {#if message}· {message}{/if}
    <button onclick={() => { revealed = true; failed = true }} disabled={solved}>Show answer</button>
    <button onclick={next}>Skip</button>
    <button onclick={stop}>Stop</button>
  {/if}
</p>

<Staff {bars} />
