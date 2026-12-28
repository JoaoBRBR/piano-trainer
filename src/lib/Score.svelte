<script lang="ts">
  import { Renderer, Stave, StaveConnector } from 'vexflow'
  import { app } from './input.svelte'
  import { keyName } from './music'
  import type { Bar } from './reading'
  import ScoreChunk, { BEAT, CHUNK_BARS, HEIGHT, LEAD } from './ScoreChunk.svelte'

  let { bars, fifths, colors, beat, smooth }: {
    bars: Bar[]
    fifths: number
    colors: Record<string, string>
    /** The beat that sits on the play line. */
    beat: number
    /** Glide to the new position (wait mode), rather than follow each frame. */
    smooth: boolean
  } = $props()

  let header: HTMLDivElement
  let width = $state(800)
  let headerWidth = $state(80)
  let screenHeight = $state(window.innerHeight)
  // As large as fits while leaving room for the controls and the keyboard.
  const scale = $derived(Math.max(0.8, Math.min(1.8, width / 700, (screenHeight - (app.running ? 180 : 480)) / HEIGHT)))

  // Only the chunks around the play line are drawn, so endless mode stays light.
  const chunks = $derived.by(() => {
    const current = Math.max(0, Math.floor(beat / (4 * CHUNK_BARS)))
    const out: number[] = []
    for (let c = Math.max(0, current - 1); c <= current + 2 && c * CHUNK_BARS < bars.length; c++) out.push(c)
    return out
  })

  /** The clefs and key signature stay still while the music moves behind them. */
  function drawHeader() {
    header.replaceChildren()
    const renderer = new Renderer(header, Renderer.Backends.SVG)
    const context = renderer.getContext()
    const staves = (['treble', 'bass'] as const).map((clef, i) => {
      const stave = new Stave(24, 40 + i * 110, 200)
      stave.addClef(clef).addKeySignature(keyName(fifths))
      return stave
    })
    const end = Math.max(...staves.map((s) => s.getNoteStartX()))
    renderer.resize(end, HEIGHT)
    for (const stave of staves) {
      stave.setWidth(end - 24)
      stave.setEndBarType(1)
      stave.setContext(context).draw()
    }
    for (const type of ['brace', 'singleLeft'] as const) {
      new StaveConnector(staves[0], staves[1]).setType(type).setContext(context).draw()
    }
    headerWidth = end
    const svg = header.querySelector('svg')!
    svg.setAttribute('viewBox', `0 0 ${end} ${HEIGHT}`)
    header.style.width = header.style.height = '100%'
    svg.style.width = svg.style.height = '100%'
  }

  $effect(() => {
    void fifths
    document.fonts.ready.then(drawHeader)
  })

  // Far enough in that the notes just played stay in view, with their colours.
  const playLine = $derived(Math.min(260, (width / scale) * 0.33))
</script>

<svelte:window bind:innerHeight={screenHeight} />

<div class="score paper" bind:clientWidth={width} style:height="{HEIGHT * scale}px">
  <div class="header" style:width="{headerWidth * scale}px"><div bind:this={header}></div></div>
  <div class="window" style:left="{headerWidth * scale}px">
    <div class="line" style:left="{playLine * scale}px"></div>
    <div
      class={['track', { smooth }]}
      style:transform="translateX({(playLine - LEAD - 6 - beat * BEAT) * scale}px)"
    >
      {#each chunks as c (c)}
        <ScoreChunk
          bars={bars.slice(c * CHUNK_BARS, (c + 1) * CHUNK_BARS)}
          first={c * CHUNK_BARS}
          {fifths}
          {colors}
          {scale}
        />
      {/each}
    </div>
  </div>
</div>

<style>
  .score { position: relative; overflow: hidden; }
  .header { position: absolute; top: 0; bottom: 0; left: 0; }
  .header > div { width: 100%; height: 100%; }
  .window { position: absolute; top: 0; bottom: 0; right: 0; overflow: hidden; }
  .track { position: absolute; top: 0; left: 0; }
  .smooth { transition: transform 0.25s ease-out; }
  .line {
    position: absolute;
    top: 12%;
    bottom: 12%;
    width: 18px;
    margin-left: -9px;
    background: rgb(37 99 235 / 0.12);
    border-radius: 4px;
  }
</style>
