<script lang="ts">
  import ChordsMode from './ChordsMode.svelte'
  import {
    chordStage, nextStep, readingStage, scaleStage, stepFor, STAGES, weights,
    type Difficulty, type Outcome,
  } from './coach'
  import { db } from './db'
  import { loadSettings, saveSettings } from './input.svelte'
  import { label } from './music'
  import ReadingMode from './ReadingMode.svelte'
  import ScalesMode from './ScalesMode.svelte'
  import Staff, { type StaffBar } from './Staff.svelte'
  import { percent, seconds, summarize } from './stats'

  let { low, high, advanced }: { low: number; high: number; advanced: () => void } = $props()

  type Part = 'scales' | 'reading' | 'chords'
  const CHORDS_PER_ROUND = 10
  const SCALES_PER_ROUND = 4
  const PARTS: Part[] = ['scales', 'reading', 'chords']

  const saved = $state(
    loadSettings('coach', {
      practice: 'all' as 'all' | Part,
      difficulty: 'auto' as Difficulty,
      reading: 1,
      chords: 1,
      scales: 1,
      /** Average answer time of the last round, to show whether it got faster. */
      last: {} as Partial<Record<Part, number>>,
    }),
  )
  // A choice saved before scales joined the round.
  if (!['all', ...PARTS].includes(saved.practice)) saved.practice = 'all'
  $effect(() => saveSettings('coach', saved))

  let screen = $state<'ready' | 'loading' | 'playing' | 'results'>('ready')
  let queue = $state<Part[]>([])
  let weight = $state.raw<(item: string) => number>(() => 1)
  let step = $state(1)
  let stage = $state<ReturnType<typeof readingStage> | null>(null)
  let results = $state<
    { part: Part; outcomes: Outcome[]; step: number; next: number; before?: number }[]
  >([])

  async function start() {
    screen = 'loading'
    // Without saved history the round is still playable, only not tailored.
    const history = await db.attempts.toArray().catch(() => [])
    weight = weights(history)
    results = []
    queue = saved.practice === 'all' ? [...PARTS] : [saved.practice]
    play()
  }

  function play() {
    const part = queue[0]
    step = stepFor(saved.difficulty, saved[part], STAGES[part])
    stage = part === 'reading' ? readingStage(step) : null
    screen = 'playing'
  }

  function done(outcomes: Outcome[], stopped = false) {
    const part = queue[0]
    // A round stopped before the end still shows its score.
    if (outcomes.length) {
      const next = saved.difficulty === 'auto' ? nextStep(step, outcomes, STAGES[part]) : step
      const before = saved.last[part]
      const average = summarize(outcomes.map((o) => ({ ...o, at: 0, source: 'midi' as const }))).avgMs
      if (average !== null) saved.last[part] = average
      if (saved.difficulty === 'auto') saved[part] = next
      results.push({ part, outcomes, step, next, before })
    }
    queue = stopped ? [] : queue.slice(1)
    if (queue.length) play()
    else screen = results.length ? 'results' : 'ready'
  }

  const score = (outcomes: Outcome[]) =>
    summarize(outcomes.map((o) => ({ ...o, at: 0, source: 'midi' as const })))

  /** Missed items, the most missed first. */
  function missed(outcomes: Outcome[]) {
    const found = new Map<string, Outcome & { times: number }>()
    for (const o of outcomes.filter((o) => !o.correct)) {
      found.set(o.item, { ...o, times: (found.get(o.item)?.times ?? 0) + 1 })
    }
    return [...found.values()].sort((a, b) => b.times - a.times).slice(0, 8)
  }

  const picture = (items: Outcome[]): StaffBar[] =>
    items.map((o) => {
      const red = o.pitches.map((pitch) => ({ pitch, color: '#c62828' }))
      // A scale is read note by note, a chord or single note all at once.
      return {
        [o.clef]: o.mode === 'scales'
          ? red.map((note) => ({ duration: 'q' as const, notes: [note] }))
          : [{ duration: 'w' as const, notes: red }],
      }
    })

  const name = (o: Outcome) => (o.mode === 'reading' ? `${label(o.pitches[0])} (${o.clef})` : o.item)
  const TITLES = { scales: 'Scales', reading: 'Reading', chords: 'Chords' }
</script>

{#if screen === 'playing' && queue[0] === 'reading' && stage}
  <ReadingMode {low} {high} guided={{ stage, weight, done }} />
{:else if screen === 'playing' && queue[0] === 'scales'}
  <ScalesMode guided={{ stage: scaleStage(step), count: SCALES_PER_ROUND, weight, done }} />
{:else if screen === 'playing'}
  <ChordsMode guided={{ stage: chordStage(step), count: CHORDS_PER_ROUND, weight, done }} />
{:else if screen === 'results'}
  {#each results as r (r.part)}
    {const s = $derived(score(r.outcomes))}
    {const wrong = $derived(missed(r.outcomes))}
    <section>
      <h2>{TITLES[r.part]}: {percent(s.accuracy)}</h2>
      <p>
        {s.count - wrong.reduce((sum, w) => sum + w.times, 0)} of {s.count} right first time
        {#if s.avgMs !== null}
          · {seconds(s.avgMs)} each
          {#if r.before}({s.avgMs <= r.before ? 'faster' : 'slower'} than {seconds(r.before)} last time){/if}
        {/if}
      </p>
      {#if r.next > r.step}<p><strong>Well done, the next round is harder.</strong></p>
      {:else if r.next < r.step}<p>The next round will be a bit easier.</p>{/if}
      {#if wrong.length}
        <p>You missed: {wrong.map((w) => (w.times > 1 ? `${name(w)} ×${w.times}` : name(w))).join(', ')}</p>
        <Staff bars={picture(r.part === 'scales' ? wrong.slice(0, 2) : wrong)} />
      {:else}
        <p>Nothing missed.</p>
      {/if}
    </section>
  {/each}
  <div class="controls">
    <button class="primary big" onclick={start}>Again</button>
    <button class="big" onclick={() => (screen = 'ready')}>Done</button>
  </div>
{:else}
  <div class="ready">
    <button class="primary start" onclick={start} disabled={screen === 'loading'}>Start</button>
    <fieldset>
      {#each [['all', 'Everything'], ['scales', 'Scales'], ['reading', 'Reading'], ['chords', 'Chords']] as const as [id, text] (id)}
        <label class="choice"><input type="radio" bind:group={saved.practice} value={id} /> {text}</label>
      {/each}
    </fieldset>
    <fieldset>
      {#each [['auto', 'Auto'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']] as const as [id, text] (id)}
        <label class="choice"><input type="radio" bind:group={saved.difficulty} value={id} /> {text}</label>
      {/each}
    </fieldset>
    <p class="faded">
      Your level: scales {saved.scales} of {STAGES.scales}, reading {saved.reading} of {STAGES.reading}, chords
      {saved.chords} of {STAGES.chords}
    </p>
    <button onclick={advanced}>Advanced</button>
  </div>
{/if}

<style>
  .ready { display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 32px 0; }
  .start { font-size: 2.2rem; padding: 18px 90px; }
  .big { font-size: 1.3rem; padding: 8px 36px; }
  .faded { color: var(--faded); margin: 0; }
  section { text-align: center; }
  h2 { margin: 8px 0 0; }
  p { margin: 6px 0; }
</style>
