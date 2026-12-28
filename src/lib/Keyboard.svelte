<script lang="ts">
  import { SvelteMap } from 'svelte/reactivity'
  import type { NoteHandler } from './midi'

  let { low, high, held, onNote }: {
    low: number
    high: number
    held: ReadonlySet<number>
    onNote: NoteHandler
  } = $props()

  const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12)

  const keys = $derived.by(() => {
    let whites = 0
    return Array.from({ length: high - low + 1 }, (_, i) => {
      const midi = low + i
      const black = isBlack(midi)
      return { midi, black, position: black ? whites : whites++ }
    })
  })
  const whiteCount = $derived(keys.filter((k) => !k.black).length)

  // Which note each finger is holding, so several can play at once.
  const pointers = new SvelteMap<number, number>()

  function press(e: PointerEvent, midi: number) {
    e.preventDefault()
    pointers.set(e.pointerId, midi)
    onNote(midi, true, e.timeStamp)
  }

  function release(e: PointerEvent) {
    const midi = pointers.get(e.pointerId)
    if (midi === undefined) return
    pointers.delete(e.pointerId)
    onNote(midi, false, e.timeStamp)
  }
</script>

<svelte:window onpointerup={release} onpointercancel={release} />

<div class="keyboard" style:--whites={whiteCount}>
  {#each keys as key (key.midi)}
    <button
      class={[key.black ? 'black' : 'white', { held: held.has(key.midi) }]}
      style:--position={key.position}
      aria-label="MIDI note {key.midi}"
      onpointerdown={(e) => press(e, key.midi)}
    >
      {#if key.midi % 12 === 0}<span>C{key.midi / 12 - 1}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .keyboard {
    position: relative;
    height: 140px;
    width: 100%;
    touch-action: none;
    user-select: none;
  }
  button {
    position: absolute;
    top: 0;
    margin: 0;
    padding: 0;
    border: 1px solid #222;
    border-radius: 0 0 5px 5px;
  }
  .white {
    left: calc(var(--position) * 100% / var(--whites));
    width: calc(100% / var(--whites));
    height: 100%;
    background: #fff;
  }
  .black {
    left: calc((var(--position) - 0.3) * 100% / var(--whites));
    width: calc(60% / var(--whites));
    height: 62%;
    background: #222;
    z-index: 1;
  }
  .held {
    background: #4c8dff;
  }
  span {
    position: absolute;
    bottom: 4px;
    left: 0;
    right: 0;
    font-size: 11px;
    color: #666;
  }
</style>
