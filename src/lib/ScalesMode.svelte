<script lang="ts">
  import { onMount } from 'svelte'
  import { listen, loadSettings, record, saveSettings, type Source } from './input.svelte'
  import { noteName, pitchClass, spell } from './music'
  import { randomScale, type MinorType, type Scale } from './scales'
  import Staff, { type StaffBar } from './Staff.svelte'

  const settings = $state(
    loadSettings('scales', {
      kind: 'major' as 'major' | 'minor' | 'both',
      minor: 'natural' as MinorType,
      upAndDown: false,
      maxAccidentals: 2,
      prompt: 'name' as 'name' | 'signature' | 'mixed',
    }),
  )
  $effect(() => saveSettings('scales', settings))

  let scale = $state<Scale | null>(null)
  let asSignature = $state(false)
  let at = $state(0)
  let failed = $state(false)
  let revealed = $state(false)
  let message = $state('')
  let startedAt = 0
  let timer: number | undefined

  const solved = $derived(scale !== null && at >= scale.notes.length)

  function next() {
    scale = randomScale(
      { ...settings, qualities: settings.kind === 'both' ? ['major', 'minor'] : [settings.kind] },
      scale?.name,
    )
    asSignature = settings.prompt === 'signature' || (settings.prompt === 'mixed' && Math.random() < 0.5)
    at = 0
    failed = false
    revealed = false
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
      message = `${noteName(spell(midi, scale.fifths))} is not note ${at + 1}.`
      return
    }
    at++
    message = ''
    if (at === scale.notes.length) {
      record({ source, mode: 'scales', item: scale.name, correct: !failed, ms: time - startedAt })
      timer = window.setTimeout(next, 1500)
    }
  }

  onMount(() => {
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
    const shown = revealed ? scale.notes : scale.notes.slice(0, at)
    return [{
      treble: shown.map((pitch, i) => ({
        duration: 'q' as const,
        notes: [{ pitch, color: i < at ? '#1a8f3c' : '#888' }],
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

<p class="hint">
  {#if !scale}
    <button class="primary" onclick={next}>Start</button> Play each scale in order, in any octave.
  {:else}
    <strong>{title}</strong> · {at}/{scale.notes.length}
    {#if solved}· {asSignature ? `${scale.name}, well done!` : 'Well done!'}{:else if message}· {message}{/if}
    <button onclick={() => { revealed = true; failed = true }} disabled={solved}>Show answer</button>
    <button onclick={next}>Skip</button>
    <button onclick={stop}>Stop</button>
  {/if}
</p>

<Staff {bars} {fifths} />
