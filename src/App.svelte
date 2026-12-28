<script lang="ts">
  import { onMount } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import Keyboard from './lib/Keyboard.svelte'
  import Staff, { type StaffNote } from './lib/Staff.svelte'
  import { db } from './lib/db'
  import { connectMidi, type MidiStatus } from './lib/midi'
  import {
    KEY_SIGNATURES, label, pickTarget, spell, targetPool,
    type DrillSettings, type Target,
  } from './lib/music'
  import { summarize, weakestNotes, type Attempt } from './lib/stats'

  const load = <T,>(key: string, fallback: T): T => {
    try {
      return { ...fallback, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
    } catch {
      return fallback
    }
  }

  let mode = $state<'play' | 'read' | 'stats'>('play')
  let settings = $state<DrillSettings>(load('drill', { clef: 'both', fifths: 0, ledger: false }))
  let range = $state(load('range', { low: 36, high: 96 }))
  let midi = $state<MidiStatus>({ state: 'ready', devices: [] })
  const held = new SvelteSet<number>()

  // Range detection: null when idle, otherwise the keys pressed so far.
  let detecting = $state<number[] | null>(null)

  let target = $state<Target | null>(null)
  let shownAt = 0
  let wrong = $state<number | null>(null)
  let solved = $state(false)
  let session = $state<Attempt[]>([])
  let history = $state<Attempt[]>([])
  let saveError = $state(false)
  let nextTimer: number | undefined

  $effect(() => localStorage.setItem('drill', JSON.stringify(settings)))
  $effect(() => localStorage.setItem('range', JSON.stringify(range)))

  const staffNotes = $derived.by((): StaffNote[] => {
    if (mode === 'play') {
      return [...held].map((m) => ({ pitch: spell(m, settings.fifths), clef: m >= 60 ? 'treble' : 'bass' }))
    }
    if (!target) return []
    const notes: StaffNote[] = [{ ...target, color: solved ? '#1a8f3c' : undefined }]
    if (wrong !== null) {
      // Stay on the target's staff unless that would take many ledger lines.
      const fits = target.clef === 'treble' ? wrong >= 55 : wrong <= 65
      const other = target.clef === 'treble' ? 'bass' : 'treble'
      notes.push({ pitch: spell(wrong, settings.fifths), clef: fits ? target.clef : other, color: '#d32f2f' })
    }
    return notes
  })

  function next() {
    const pool = targetPool(settings, range.low, range.high)
    target = pool.length ? pickTarget(pool, target ?? undefined) : null
    wrong = null
    solved = false
    // Time starts once the note is on screen.
    requestAnimationFrame(() => (shownAt = performance.now()))
  }

  function stop() {
    clearTimeout(nextTimer)
    target = null
    wrong = null
    solved = false
  }

  function answer(played: number, time: number, source: Attempt['source']) {
    if (!target || solved) return
    const correct = played === target.pitch.midi
    // Only the first key pressed for each note counts.
    if (wrong === null) {
      const attempt: Attempt = {
        at: Date.now(), source, clef: target.clef, fifths: settings.fifths,
        target: target.pitch.midi, note: label(target.pitch), played, correct,
        ms: Math.max(0, time - shownAt),
      }
      session.push(attempt)
      db.attempts.add(attempt).catch(() => (saveError = true))
    }
    if (correct) {
      solved = true
      wrong = null
      nextTimer = setTimeout(next, 350)
    } else {
      wrong = played
    }
  }

  function noteEvent(note: number, on: boolean, time: number, source: Attempt['source']) {
    if (!on) {
      held.delete(note)
      return
    }
    held.add(note)
    if (detecting) {
      detecting.push(note)
      if (detecting.length === 2) {
        range = { low: Math.min(...detecting), high: Math.max(...detecting) }
        detecting = null
      }
    } else if (mode === 'read') {
      answer(note, time, source)
    }
  }

  async function show(view: typeof mode) {
    stop()
    detecting = null
    mode = view
    if (view === 'stats') {
      try {
        history = await db.attempts.toArray()
      } catch {
        saveError = true
      }
    }
  }

  const connect = () =>
    connectMidi(
      (n, on, t) => noteEvent(n, on, t, 'midi'),
      (status) => {
        midi = status
        held.clear()
      },
    )

  onMount(() => void connect())

  // Screen taps are much slower than real keys, so they are never mixed.
  const measured = $derived(
    history.some((a) => a.source === 'midi') ? history.filter((a) => a.source === 'midi') : history,
  )
  const count = (n: number) => `${n} ${n === 1 ? 'note' : 'notes'}`
  const percent = (x: number) => `${Math.round(x * 100)}%`
  const seconds = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(2)} s`)
</script>

<main>
  <header>
    <nav>
      {#each [['play', 'Free play'], ['read', 'Note reading'], ['stats', 'Progress']] as const as [view, name] (view)}
        <button class={{ active: mode === view }} onclick={() => show(view)}>{name}</button>
      {/each}
    </nav>
    <div class="status">
      {#if midi.state === 'unsupported'}
        This browser has no MIDI support. Use Chrome, Chromium, Edge or Firefox.
      {:else if midi.state === 'denied'}
        MIDI access was blocked. <button onclick={connect}>Try again</button>
      {:else if midi.devices.length}
        🎹 {midi.devices.join(', ')}
      {:else}
        No MIDI keyboard found. Plug one in, or use the keys below.
      {/if}
    </div>
  </header>

  {#if saveError}<p class="error">Progress could not be saved in this browser.</p>{/if}

  {#if mode !== 'stats'}
    <div class="controls">
      <label>Key
        <select bind:value={settings.fifths} onchange={stop}>
          {#each KEY_SIGNATURES as k (k.fifths)}<option value={k.fifths}>{k.name} major</option>{/each}
        </select>
      </label>
      {#if mode === 'read'}
        <label>Clef
          <select bind:value={settings.clef} onchange={stop}>
            <option value="both">Both</option>
            <option value="treble">Treble</option>
            <option value="bass">Bass</option>
          </select>
        </label>
        <label><input type="checkbox" bind:checked={settings.ledger} onchange={stop} /> Ledger lines</label>
      {/if}
      <button onclick={() => (detecting = detecting ? null : [])}>
        {detecting ? 'Cancel' : 'Set keyboard range'}
      </button>
    </div>

    <p class="hint">
      {#if detecting}
        Press the {detecting.length ? 'other end' : 'lowest key'} of your keyboard.
      {:else if mode === 'play'}
        Play anything and see it written.
      {:else if !target}
        <button class="primary" onclick={() => { session = []; next() }}>Start</button>
      {:else}
        {count(session.length)} · {percent(summarize(session).accuracy)} right ·
        {seconds(summarize(session).avgMs)} average
        <button onclick={stop}>Stop</button>
      {/if}
    </p>

    <Staff notes={staffNotes} fifths={settings.fifths} />
    <Keyboard low={range.low} high={range.high} {held} onNote={(n, on, t) => noteEvent(n, on, t, 'screen')} />
  {:else if !measured.length}
    <p class="hint">Nothing yet. Play a few rounds of note reading first.</p>
  {:else}
    <p class="hint">
      {count(measured.length)} · {percent(summarize(measured).accuracy)} right ·
      {seconds(summarize(measured).avgMs)} average
      ({measured[0].source === 'midi' ? 'MIDI keyboard' : 'on-screen keys'})
    </p>
    <table>
      <thead><tr><th>Weakest notes</th><th>Clef</th><th>Tries</th><th>Right</th><th>Average</th></tr></thead>
      <tbody>
        {#each weakestNotes(measured) as s (s.clef + s.note)}
          <tr><td>{s.note}</td><td>{s.clef}</td><td>{s.count}</td><td>{percent(s.accuracy)}</td><td>{seconds(s.avgMs)}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
</main>
