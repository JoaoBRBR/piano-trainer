<script lang="ts">
  import { onMount } from 'svelte'
  import ChordsMode from './lib/ChordsMode.svelte'
  import Coach from './lib/Coach.svelte'
  import FreePlay from './lib/FreePlay.svelte'
  import { app, connect, emit, held, listen, loadSettings, saveSettings } from './lib/input.svelte'
  import Keyboard from './lib/Keyboard.svelte'
  import Library from './lib/Library.svelte'
  import Progress from './lib/Progress.svelte'
  import ReadingMode from './lib/ReadingMode.svelte'
  import ScalesMode from './lib/ScalesMode.svelte'
  import { applyTheme, theme } from './lib/theme.svelte'

  const VIEWS = [
    { id: 'reading', name: 'Sheet reading', sign: '𝄞', text: 'Read and play, at your pace or in time.' },
    { id: 'scales', name: 'Scales', sign: '♯', text: 'Play a scale from its name or key signature.' },
    { id: 'chords', name: 'Chords', sign: '♬', text: 'Triads, sevenths and their inversions.' },
    { id: 'music', name: 'My music', sign: '♫', text: 'Import your own pieces and read them.' },
    { id: 'play', name: 'Free play', sign: '♪', text: 'Play anything and see it written.' },
    { id: 'progress', name: 'Progress', sign: '𝄇', text: 'See what to practise next.' },
  ] as const

  let view = $state<(typeof VIEWS)[number]['id'] | 'home' | 'advanced'>('home')
  const current = $derived(VIEWS.find((v) => v.id === view))
  const needsKeys = $derived(['reading', 'scales', 'chords', 'play'].includes(view))

  let range = $state(loadSettings('range', { low: 36, high: 96 }))
  $effect(() => saveSettings('range', range))
  $effect(applyTheme)

  // With a real keyboard, the one on screen only takes up room during exercises.
  const showKeys = $derived(!app.running || !app.midi.devices.length)

  // Range detection: null when idle, otherwise the keys pressed so far.
  let detecting = $state<number[] | null>(null)

  function go(to: typeof view) {
    view = to
    detecting = null
  }

  // Playing on a MIDI keyboard doesn't touch the screen, so keep a tablet from sleeping.
  $effect(() => {
    if (!app.running) return
    const lock = navigator.wakeLock?.request('screen').catch(() => null)
    return () => void lock?.then((l) => l?.release())
  })

  onMount(() => {
    // Ask the browser not to clear progress and imported music when space runs low.
    void navigator.storage?.persist?.()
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
  {#if !app.running}
  <header>
    <div>
      {#if view === 'advanced'}
        <button onclick={() => go('home')}>← Back</button>
      {:else if current}
        <button onclick={() => go('advanced')}>← Menu</button>
      {/if}
    </div>
    <h1>{current?.name ?? (view === 'advanced' ? 'Advanced' : 'Piano Trainer')}</h1>
    <div class="tools">
      <button onclick={() => (theme.dark = !theme.dark)}>{theme.dark ? 'Light' : 'Dark'}</button>
    </div>
  </header>

  <div class="status">
    {#if app.midi.state === 'unsupported'}
      This browser has no MIDI support. Use Chrome, Chromium, Edge or Firefox.
    {:else if app.midi.state === 'denied'}
      MIDI access was blocked. <button class="link" onclick={connect}>Try again</button>
    {:else if app.midi.devices.length}
      Connected: {app.midi.devices.join(', ')}
    {:else}
      No MIDI keyboard found. Plug one in, or use the keys on screen.
    {/if}
    <button class="link" onclick={() => (detecting = detecting ? null : [])}>
      {detecting ? 'Cancel' : 'Set keyboard range'}
    </button>
  </div>
  {/if}

  {#if app.saveError}<p class="error">Your data could not be saved in this browser.</p>{/if}

  {#if detecting}
    <!-- The exercise is closed meanwhile, so these two keys are not judged. -->
    <p class="hint">Press the {detecting.length ? 'other end' : 'lowest key'} of your keyboard.</p>
  {:else if view === 'home'}
    <Coach low={range.low} high={range.high} advanced={() => go('advanced')} />
  {:else if view === 'advanced'}
    <div class="menu">
      {#each VIEWS as v (v.id)}
        <button class="card" onclick={() => go(v.id)}>
          <span class="sign">{v.sign}</span>
          <strong>{v.name}</strong>
          <span>{v.text}</span>
        </button>
      {/each}
    </div>
  {:else if view === 'reading'}
    <ReadingMode low={range.low} high={range.high} />
  {:else if view === 'scales'}
    <ScalesMode />
  {:else if view === 'chords'}
    <ChordsMode />
  {:else if view === 'music'}
    <Library />
  {:else if view === 'play'}
    <FreePlay />
  {:else}
    <Progress />
  {/if}

  {#if ((needsKeys || view === 'home') && app.running && showKeys) || (needsKeys && showKeys) || detecting}
    <Keyboard low={range.low} high={range.high} {held} onNote={(n, on, t) => emit(n, on, t, 'screen')} />
  {/if}
</main>
