<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import type { Outcome, ReadingStage } from './coach'
  import { app, listen, loadSettings, record, saveSettings, type Source } from './input.svelte'
  import { createMetronome } from './metronome'
  import { KEY_SIGNATURES, label, spell } from './music'
  import { LEVELS, makePhrase, steps, type Bar, type ClefChoice } from './reading'
  import Score from './Score.svelte'
  import { percent } from './stats'
  import { findHit, hitWindow, nextLevel } from './timing'

  /** A round chosen by the coach, instead of the player's own settings. */
  export interface GuidedReading {
    stage: ReadingStage
    weight: (item: string) => number
    done: (outcomes: Outcome[], stopped?: boolean) => void
  }

  let { low, high, guided }: { low: number; high: number; guided?: GuidedReading } = $props()
  // The coach's round is fixed for as long as this screen lives.
  const coach = untrack(() => guided)


  const defaults = {
    level: 1,
    clef: 'both' as ClefChoice,
    fifths: 0,
    pace: 'wait' as 'wait' | 'time',
    length: 'piece' as 'piece' | 'endless',
    bpm: 60,
    click: true,
  }
  const settings = $state(
    untrack(() =>
      guided
        ? { ...defaults, level: guided.stage.level, fifths: guided.stage.fifths }
        : loadSettings('reading', defaults),
    ),
  )
  $effect(() => {
    if (!coach) saveSettings('reading', settings)
  })

  const PIECE_BARS = 8
  const COUNT_IN = 4
  /** Endless mode reconsiders the level after this many bars. */
  const BLOCK_BARS = 8

  let running = $state(false)
  let bars = $state<Bar[]>([])
  let level = $state(1)
  /** First step that still needs something played. */
  let at = $state(0)
  let beat = $state(0)
  /** Results by "step:clef". */
  let done = $state<Record<string, 'right' | 'flawed' | 'missed'>>({})
  /** Wrong keys pressed for each note. */
  let flawed: Record<string, number> = {}
  let outcomes: Outcome[] = []
  let message = $state('')
  let score = $state({ right: 0, all: 0 })
  let offsets: number[] = []
  let blocks = 0
  let missedInARow = 0
  let stepStart = 0
  let zero = 0
  let nextClick = 0
  let frame = 0
  let timer: number | undefined
  let metronome: ReturnType<typeof createMetronome> | null = null

  const moments = $derived(steps(bars))
  const timed = $derived(settings.pace === 'time')

  const phrase = (count: number) =>
    makePhrase({ ...settings, level, low, high, bars: count, after: bars.at(-1), weight: coach?.weight })

  function start() {
    halt()
    level = settings.level
    bars = []
    bars = phrase(settings.length === 'piece' ? PIECE_BARS : BLOCK_BARS * 2)
    at = 0
    done = {}
    flawed = {}
    outcomes = []
    score = { right: 0, all: 0 }
    offsets = []
    blocks = 0
    missedInARow = 0
    message = ''
    running = true
    if (timed) {
      metronome = settings.click ? createMetronome() : null
      beat = -COUNT_IN
      nextClick = -COUNT_IN
      zero = performance.now() + COUNT_IN * (60_000 / settings.bpm)
      frame = requestAnimationFrame(tick)
    } else {
      beat = 0
      stepStart = performance.now()
    }
  }

  function halt() {
    cancelAnimationFrame(frame)
    metronome?.close()
    metronome = null
    running = false
  }

  function reset() {
    halt()
    bars = []
    message = ''
    beat = 0
  }

  function stop() {
    if (coach) {
      halt()
      coach.done(outcomes, true)
    } else if (score.all) finish('Stopped.')
    else reset()
  }

  function finish(reason: string) {
    halt()
    const mean = offsets.reduce((sum, o) => sum + o, 0) / (offsets.length || 1)
    const lean = offsets.length ? ` · ${Math.abs(Math.round(mean))} ms ${mean < 0 ? 'early' : 'late'} on average` : ''
    message = `${reason} ${score.right} of ${score.all} right${lean}.`
  }

  function resolve(step: number, clef: 'treble' | 'bass', correct: boolean, source: Source, ms: number | null, offset?: number) {
    const note = moments[step].notes.find((n) => n.clef === clef)!
    done[`${step}:${clef}`] = offset === undefined && ms === null ? 'missed' : correct ? 'right' : 'flawed'
    const item = `${label(note.pitch)} ${clef}`
    record({ source, mode: 'reading', item, correct, ms, offset })
    outcomes.push({ mode: 'reading', item, correct, ms, pitches: [note.pitch], clef })
    score.all++
    if (correct) score.right++
  }

  const isDone = (step: number, clef: string) => `${step}:${clef}` in done

  /** Moves past finished steps, adds music and ends the piece. */
  function advance() {
    while (at < moments.length && moments[at].notes.every((n) => isDone(at, n.clef))) at++
    if (settings.length === 'endless') {
      const current = moments[at]?.notes[0].bar ?? bars.length
      if (current >= (blocks + 1) * BLOCK_BARS) {
        const inBlock = Object.entries(done).filter(
          ([id]) => Math.floor(moments[Number(id.split(':')[0])].notes[0].bar / BLOCK_BARS) === blocks,
        )
        const right = inBlock.filter(([, r]) => r === 'right').length
        level = nextLevel(level, right, inBlock.length, LEVELS.length)
        blocks++
      }
      if (current >= bars.length - 6) bars.push(...phrase(4))
    } else if (at >= moments.length) {
      finish('Piece finished!')
      if (coach) timer = window.setTimeout(() => coach.done(outcomes), 900)
    }
  }

  function tick() {
    const now = performance.now()
    const beatMs = 60_000 / settings.bpm
    beat = (now - zero) / beatMs
    while (metronome && nextClick < beat + 0.5) {
      metronome.click(zero + nextClick * beatMs - now, ((nextClick % 4) + 4) % 4 === 0)
      nextClick++
    }
    // Whatever has gone past the play line unplayed is missed.
    while (running && at < moments.length && moments[at].beat + hitWindow(settings.bpm) < beat) {
      for (const n of moments[at].notes) {
        if (isDone(at, n.clef)) continue
        resolve(at, n.clef, false, 'midi', null)
        missedInARow++
      }
      advance()
    }
    if (running && missedInARow >= 12) finish('Stopped, as nothing was being played.')
    if (running) frame = requestAnimationFrame(tick)
  }

  function wrong(step: number, midi: number) {
    const waiting = moments[step].notes.filter((n) => !isDone(step, n.clef))
    if (!waiting.length) return
    // Blame the hand whose note is closest to the key pressed.
    const near = waiting.reduce((a, b) => (Math.abs(b.pitch.midi - midi) < Math.abs(a.pitch.midi - midi) ? b : a))
    const id = `${step}:${near.clef}`
    flawed[id] = (flawed[id] ?? 0) + 1
    // After a few tries, say what the note is so nobody stays stuck.
    message = flawed[id] >= 3
      ? `This one is ${waiting.map((n) => label(n.pitch)).join(' and ')}`
      : `You played ${label(spell(midi, settings.fifths))}`
  }

  function press(midi: number, time: number, source: Source) {
    if (!running || at >= moments.length) return
    if (timed) {
      const beatMs = 60_000 / settings.bpm
      const played = (time - zero) / beatMs
      const hit = findHit(moments, isDone, played, midi, hitWindow(settings.bpm))
      if (hit) {
        const offset = Math.round((played - moments[hit.step].beat) * beatMs)
        offsets.push(offset)
        missedInARow = 0
        message = ''
        resolve(hit.step, hit.clef, !flawed[`${hit.step}:${hit.clef}`], source, null, offset)
        advance()
      } else if (played > -0.5) {
        wrong(at, midi)
      }
      return
    }
    const hits = moments[at].notes.filter((n) => n.pitch.midi === midi && !isDone(at, n.clef))
    if (!hits.length) {
      if (!moments[at].notes.some((n) => n.pitch.midi === midi)) wrong(at, midi)
      return
    }
    const step = at
    for (const n of hits) resolve(step, n.clef, !flawed[`${step}:${n.clef}`], source, Math.max(0, time - stepStart))
    message = ''
    advance()
    if (at > step) {
      stepStart = time
      beat = moments[at]?.beat ?? beat
    }
  }

  $effect(() => {
    // A coach's round stays clean until its results take over.
    app.running = running || coach !== undefined
    return () => void (app.running = false)
  })

  onMount(() => {
    if (coach) start()
    const unlisten = listen((midi, on, time, source) => on && press(midi, time, source))
    // A hidden page stops animating, which would count every note as missed.
    const hidden = () => document.hidden && running && timed && finish('Stopped while the page was hidden.')
    document.addEventListener('visibilitychange', hidden)
    return () => {
      unlisten()
      document.removeEventListener('visibilitychange', hidden)
      clearTimeout(timer)
      halt()
    }
  })

  const colors = $derived.by(() => {
    const out: Record<string, string> = {}
    moments.forEach((step, i) => {
      for (const n of step.notes) {
        const result = done[`${i}:${n.clef}`]
        const color = result
          ? { right: '#1a8f3c', flawed: '#d98200', missed: '#c62828' }[result]
          : i === at && !timed && running ? '#2563eb' : undefined
        if (color) out[`${n.bar}:${n.clef}:${n.index}`] = color
      }
    })
    return out
  })
</script>

{#if !running && !coach}
<div class="controls" onchange={reset}>
  <fieldset>
    <label class="choice"><input type="radio" bind:group={settings.pace} value="wait" /> Wait for me</label>
    <label class="choice"><input type="radio" bind:group={settings.pace} value="time" /> Keep time</label>
  </fieldset>
  <fieldset>
    <label class="choice"><input type="radio" bind:group={settings.length} value="piece" /> Short piece</label>
    <label class="choice"><input type="radio" bind:group={settings.length} value="endless" /> Endless</label>
  </fieldset>
</div>
<div class="controls" onchange={reset}>
  <label>{settings.length === 'endless' ? 'Start at' : 'Level'}
    <select bind:value={settings.level}>
      {#each LEVELS as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
    </select>
  </label>
  <label>Clef
    <select bind:value={settings.clef}>
      <option value="both">Both hands</option>
      <option value="treble">G clef (treble)</option>
      <option value="bass">F clef (bass)</option>
    </select>
  </label>
  <label>Key
    <select bind:value={settings.fifths}>
      {#each KEY_SIGNATURES as k (k.fifths)}<option value={k.fifths}>{k.name} major</option>{/each}
    </select>
  </label>
  {#if timed}
    <label>Tempo
      <input type="range" min="40" max="140" step="4" bind:value={settings.bpm} /> {settings.bpm}
    </label>
    <label><input type="checkbox" bind:checked={settings.click} /> Metronome</label>
  {/if}
</div>
{/if}

<p class="hint">
  {#if running}
    {#if timed && beat < 0}
      <strong class="count">{Math.min(COUNT_IN, Math.floor(beat + COUNT_IN) + 1)}</strong>
    {:else}
      {#if settings.length === 'endless'}Level {level} ·{/if}
      {message || (timed ? 'Play as the notes reach the line.' : 'Play the blue notes.')}
      {#if score.all}· {percent(score.right / score.all)} right{/if}
    {/if}
    <button onclick={stop}>Stop</button>
  {:else if coach}
    {message}
  {:else}
    {message || LEVELS.find((l) => l.id === settings.level)?.description}
    <button class="primary" onclick={start}>{message ? 'Play again' : 'Start'}</button>
  {/if}
</p>

{#if bars.length}
  <Score {bars} fifths={settings.fifths} {colors} {beat} smooth={!timed} />
{:else}
  <div class="paper empty">Press Start and the music appears here.</div>
{/if}
