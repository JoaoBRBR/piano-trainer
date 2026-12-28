<script lang="ts">
  import { onMount } from 'svelte'
  import { listen, loadSettings, record, saveSettings, type Source } from './input.svelte'
  import { KEY_SIGNATURES, label, spell } from './music'
  import { LEVELS, makePhrase, steps, type Bar, type ClefChoice } from './reading'
  import Staff, { type StaffBar } from './Staff.svelte'
  import { percent } from './stats'

  const settings = $state(
    loadSettings('reading', { level: 1, clef: 'both' as ClefChoice, fifths: 0 }),
  )
  $effect(() => saveSettings('reading', settings))

  let { low, high }: { low: number; high: number } = $props()

  let phrase = $state<Bar[]>([])
  let at = $state(0)
  /** Notes pressed and notes missed, as "step:clef". */
  let got = $state<string[]>([])
  let missed = $state<string[]>([])
  let message = $state('')
  let total = $state({ right: 0, all: 0 })
  let stepStart = 0
  let timer: number | undefined

  const moments = $derived(steps(phrase))
  const finished = $derived(phrase.length > 0 && at >= moments.length)
  const level = $derived(LEVELS.find((l) => l.id === settings.level) ?? LEVELS[0])

  function next() {
    phrase = makePhrase({ ...settings, low, high })
    at = 0
    got = []
    missed = []
    message = ''
    requestAnimationFrame(() => (stepStart = performance.now()))
  }

  function stop() {
    clearTimeout(timer)
    phrase = []
    message = ''
  }

  function press(midi: number, time: number, source: Source) {
    const step = moments[at]
    if (!step) return
    const waiting = step.notes.filter((n) => !got.includes(`${at}:${n.clef}`))
    const hits = waiting.filter((n) => n.pitch.midi === midi)
    if (hits.length) {
      for (const n of hits) {
        const id = `${at}:${n.clef}`
        const correct = !missed.includes(id)
        record({
          source, mode: 'reading', item: `${label(n.pitch)} ${n.clef}`, correct,
          ms: Math.max(0, time - stepStart),
        })
        got.push(id)
        total.all++
        if (correct) total.right++
      }
      message = ''
      if (hits.length === waiting.length) {
        at++
        stepStart = time
        if (at >= moments.length) timer = setTimeout(next, 1500)
      }
    } else if (!step.notes.some((n) => n.pitch.midi === midi)) {
      // Blame the mistake on the hand whose note is closest to the key pressed.
      const near = waiting.reduce((a, b) =>
        Math.abs(b.pitch.midi - midi) < Math.abs(a.pitch.midi - midi) ? b : a,
      )
      missed.push(`${at}:${near.clef}`)
      message = `You played ${label(spell(midi, settings.fifths))}`
    }
  }

  onMount(() => {
    const unlisten = listen((midi, on, time, source) => on && press(midi, time, source))
    return () => {
      unlisten()
      clearTimeout(timer)
    }
  })

  // Colour each note by what happened to it.
  const bars = $derived.by((): StaffBar[] => {
    const colors = new Map<string, string>()
    moments.forEach((step, i) => {
      for (const n of step.notes) {
        const id = `${i}:${n.clef}`
        const color = got.includes(id)
          ? missed.includes(id) ? '#d98200' : '#1a8f3c'
          : i !== at ? undefined : missed.includes(id) ? '#d32f2f' : '#2563eb'
        if (color) colors.set(`${n.bar}:${n.clef}:${n.index}`, color)
      }
    })
    return phrase.map((bar, b) => {
      const out: StaffBar = {}
      for (const clef of ['treble', 'bass'] as const) {
        out[clef] = bar[clef]?.map((e, i) => ({
          duration: e.duration,
          notes: e.notes.map((pitch) => ({ pitch, color: colors.get(`${b}:${clef}:${i}`) })),
        }))
      }
      return out
    })
  })
</script>

<div class="controls" onchange={stop}>
  <label>Level
    <select bind:value={settings.level}>
      {#each LEVELS as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
    </select>
  </label>
  <label>Clef
    <select bind:value={settings.clef}>
      <option value="both">Both (two hands)</option>
      <option value="treble">G clef (treble)</option>
      <option value="bass">F clef (bass)</option>
    </select>
  </label>
  <label>Key
    <select bind:value={settings.fifths}>
      {#each KEY_SIGNATURES as k (k.fifths)}<option value={k.fifths}>{k.name} major</option>{/each}
    </select>
  </label>
</div>

<p class="hint">
  {#if !phrase.length}
    <button class="primary" onclick={() => { total = { right: 0, all: 0 }; next() }}>Start</button>
    {level.description}
  {:else}
    {#if finished}Phrase done!{:else}{message || 'Play the blue notes.'}{/if}
    {#if total.all}· {percent(total.right / total.all)} right first time{/if}
    <button onclick={stop}>Stop</button>
  {/if}
</p>

<Staff {bars} fifths={settings.fifths} />
