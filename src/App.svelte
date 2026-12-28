<script lang="ts">
  import { onMount } from 'svelte'
  import ChordsMode from './lib/ChordsMode.svelte'
  import FreePlay from './lib/FreePlay.svelte'
  import { app, connect, emit, held, listen, loadSettings, saveSettings } from './lib/input.svelte'
  import Keyboard from './lib/Keyboard.svelte'
  import Progress from './lib/Progress.svelte'
  import ReadingMode from './lib/ReadingMode.svelte'
  import ScalesMode from './lib/ScalesMode.svelte'

  const VIEWS = [
    ['reading', 'Sheet reading'],
    ['scales', 'Scales'],
    ['chords', 'Chords'],
    ['play', 'Free play'],
    ['progress', 'Progress'],
  ] as const

  let view = $state<(typeof VIEWS)[number][0]>('reading')
  let range = $state(loadSettings('range', { low: 36, high: 96 }))
  $effect(() => saveSettings('range', range))

  // Range detection: null when idle, otherwise the keys pressed so far.
  let detecting = $state<number[] | null>(null)

  onMount(() => {
    void connect()
    return listen((note, on) => {
      if (!on || !detecting) return
      detecting.push(note)
      if (detecting.length === 2) {
        range = { low: Math.min(...detecting), high: Math.max(...detecting) }
        detecting = null
      }
    })
  })
</script>

<main>
  <header>
    <nav>
      {#each VIEWS as [id, name] (id)}
        <button class={{ active: view === id }} onclick={() => { view = id; detecting = null }}>{name}</button>
      {/each}
    </nav>
    <div class="status">
      {#if app.midi.state === 'unsupported'}
        This browser has no MIDI support. Use Chrome, Chromium, Edge or Firefox.
      {:else if app.midi.state === 'denied'}
        MIDI access was blocked. <button onclick={connect}>Try again</button>
      {:else if app.midi.devices.length}
        🎹 {app.midi.devices.join(', ')}
      {:else}
        No MIDI keyboard found. Plug one in, or use the keys below.
      {/if}
      <button onclick={() => (detecting = detecting ? null : [])}>
        {detecting ? 'Cancel' : 'Set range'}
      </button>
    </div>
  </header>

  {#if app.saveError}<p class="error">Progress could not be saved in this browser.</p>{/if}

  {#if detecting}
    <!-- The exercise is closed meanwhile, so these two keys are not judged. -->
    <p class="hint">Press the {detecting.length ? 'other end' : 'lowest key'} of your keyboard.</p>
  {:else if view === 'reading'}
    <ReadingMode low={range.low} high={range.high} />
  {:else if view === 'scales'}
    <ScalesMode />
  {:else if view === 'chords'}
    <ChordsMode />
  {:else if view === 'play'}
    <FreePlay />
  {:else}
    <Progress />
  {/if}

  {#if view !== 'progress' || detecting}
    <Keyboard low={range.low} high={range.high} {held} onNote={(n, on, t) => emit(n, on, t, 'screen')} />
  {/if}
</main>
