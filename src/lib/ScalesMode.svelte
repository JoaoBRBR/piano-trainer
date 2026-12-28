<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import type { Outcome, ScaleStage } from './coach'
  import { app, listen, loadSettings, record, saveSettings, type Source } from './input.svelte'
  import { noteName, pitchClass, spell } from './music'
  import { randomScale, type MinorType, type Scale } from './scales'
  import Staff, { type StaffBar } from './Staff.svelte'

  /** A round chosen by the coach, instead of the player's own settings. */
  export interface GuidedScales {
    stage: ScaleStage
    count: number
    weight: (item: string) => number
    done: (outcomes: Outcome[], stopped?: boolean) => void
  }

  let { guided }: { guided?: GuidedScales } = $props()
  // The coach's round is fixed for as long as this screen lives.
  const coach = untrack(() => guided)

  const defaults = {
    kind: 'major' as 'major' | 'minor' | 'both',
    minor: 'natural' as MinorType,
    upAndDown: false,
    maxAccidentals: 2,
    prompt: 'name' as 'name' | 'signature' | 'mixed',
  }
  const settings = $state(
    untrack(() => (guided ? { ...defaults, ...guided.stage } : loadSettings('scales', defaults))),
  )
  $effect(() => {
    if (!coach) saveSettings('scales', settings)
  })

  let outcomes: Outcome[] = []
  let count = $state(0)

  let scale = $state<Scale | null>(null)
  let asSignature = $state(false)
  let at = $state(0)
  let failed = $state(false)
  let tries = 0
  let message = $state('')
  let startedAt = 0
  let timer: number | undefined

  const solved = $derived(scale !== null && at >= scale.notes.length)

  function next() {
    if (coach && count >= coach.count) return coach.done(outcomes)
    scale = randomScale(
      { ...settings, qualities: settings.kind === 'both' ? ['major', 'minor'] : [settings.kind] },
      scale?.name,
      Math.random,
      coach?.weight,
    )
    asSignature = settings.prompt === 'signature' || (settings.prompt === 'mixed' && Math.random() < 0.5)
    at = 0
    tries = 0
    failed = false
    message = ''
    requestAnimationFrame(() => (startedAt = performance.now()))
  }

  function stop() {
    clearTimeout(timer)
    scale = null
  }

  function press(midi: number, time: number, source: Source) {
    if (!scale || at >= scale.notes.length) return
    // Only the note name matters, not the octave.
    if (pitchClass(midi) !== pitchClass(scale.notes[at].midi)) {
      failed = true
      tries++
      // After a few tries, say the note so nobody stays stuck.
      message = tries >= 3
        ? `Next is ${noteName(scale.notes[at])}.`
        : `${noteName(spell(midi, scale.fifths))} is not note ${at + 1}.`
      return
    }
    at++
    tries = 0
    message = ''
    if (at === scale.notes.length) {
      const outcome = { mode: 'scales' as const, item: scale.name, correct: !failed, ms: time - startedAt }
      record({ ...outcome, source })
      outcomes.push({ ...outcome, pitches: scale.notes, clef: 'treble' })
      count++
      timer = window.setTimeout(next, 1500)
    }
  }

  $effect(() => {
    app.running = scale !== null
    return () => void (app.running = false)
  })

  function leave() {
    if (coach) coach.done(outcomes, true)
    else stop()
  }

  onMount(() => {
    if (coach) next()
    const unlisten = listen((midi, on, time, source) => on && press(midi, time, source))
    return () => {
      unlisten()
      clearTimeout(timer)
    }
  })

  // By name, the key signature stays hidden because it would give the answer away.
  const fifths = $derived(scale && asSignature ? scale.fifths : 0)

  const bars = $derived.by((): StaffBar[] => {
    if (!scale) return []
    const shown = scale.notes.slice(0, at)
    return [{
      treble: shown.map((pitch, i) => ({
        duration: 'q' as const,
        notes: [{ pitch, color: '#1a8f3c' }],
      })),
    }]
  })

  const title = $derived.by(() => {
    if (!scale) return ''
    if (!asSignature) return `${scale.name} scale`
    const type = scale.quality === 'minor' && settings.minor !== 'natural' ? `${settings.minor} ` : ''
    return `The ${type}${scale.quality} scale of this key signature`
  })
</script>

{#if !scale && !coach}
<div class="controls" onchange={stop}>
  <label>Scales
    <select bind:value={settings.kind}>
      <option value="major">Major</option>
      <option value="minor">Minor</option>
      <option value="both">Major and minor</option>
    </select>
  </label>
  {#if settings.kind !== 'major'}
    <label>Minor type
      <select bind:value={settings.minor}>
        <option value="natural">Natural</option>
        <option value="harmonic">Harmonic</option>
        <option value="melodic">Melodic</option>
      </select>
    </label>
  {/if}
  <label>Up to
    <select bind:value={settings.maxAccidentals}>
      {#each [0, 1, 2, 3, 4, 5, 6] as n (n)}<option value={n}>{n} ♯/♭</option>{/each}
    </select>
  </label>
  <label>Ask by
    <select bind:value={settings.prompt}>
      <option value="name">Name</option>
      <option value="signature">Key signature</option>
      <option value="mixed">Mixed</option>
    </select>
  </label>
  <label><input type="checkbox" bind:checked={settings.upAndDown} /> Up and down</label>
</div>
{/if}

<p class="hint">
  {#if !scale}
    <button class="primary" onclick={next}>Start</button> Play each scale in order, in any octave.
  {:else}
    <strong>{title}</strong> · {at}/{scale.notes.length}
    {#if solved}· {asSignature ? `${scale.name}, well done!` : 'Well done!'}{:else if message}· {message}{/if}
    {#if coach}· {Math.min(count + 1, coach.count)} of {coach.count}{/if}
    <button onclick={leave}>Stop</button>
  {/if}
</p>

<Staff {bars} {fifths} />
