<script lang="ts">
  import { onMount } from 'svelte'
  import { db } from './db'
  import { app } from './input.svelte'
  import { percent, seconds, summarize, timing, weakest, type Attempt, type Mode } from './stats'

  const SECTIONS: { mode: Mode; name: string; unit: string }[] = [
    { mode: 'reading', name: 'Sheet reading', unit: 'notes' },
    { mode: 'scales', name: 'Scales', unit: 'scales' },
    { mode: 'chords', name: 'Chords', unit: 'chords' },
  ]

  let history = $state<Attempt[]>([])

  onMount(() => {
    db.attempts.toArray().then(
      (all) => (history = all),
      () => (app.saveError = true),
    )
  })

  // Screen taps are much slower than real keys, so they are never mixed.
  function measured(mode: Mode) {
    const own = history.filter((a) => a.mode === mode)
    const real = own.filter((a) => a.source === 'midi')
    return real.length ? real : own
  }
</script>

{#if !history.length}
  <p class="hint">Nothing yet. Practise a little first.</p>
{/if}

{#each SECTIONS as section (section.mode)}
  {const attempts = $derived(measured(section.mode))}
  {#if attempts.length}
    <h2>{section.name}</h2>
    <p class="hint">
      {attempts.length} {section.unit} · {percent(summarize(attempts).accuracy)} right ·
      {seconds(summarize(attempts).avgMs)} average
      ({attempts[0].source === 'midi' ? 'MIDI keyboard' : 'on-screen keys'})
    </p>
    {const beat = $derived(timing(attempts))}
    {#if beat}
      <p class="hint">
        In time mode: {beat.off} ms from the beat on average, tending {beat.lean < 0 ? 'early' : 'late'} by {Math.abs(beat.lean)} ms.
      </p>
    {/if}
    <table>
      <thead><tr><th>Weakest</th><th>Tries</th><th>Right</th><th>Average</th></tr></thead>
      <tbody>
        {#each weakest(attempts) as s (s.item)}
          <tr><td>{s.item}</td><td>{s.count}</td><td>{percent(s.accuracy)}</td><td>{seconds(s.avgMs)}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
{/each}

<style>
  h2 { text-align: center; margin: 12px 0 0; font-size: 1.1rem; }
</style>
