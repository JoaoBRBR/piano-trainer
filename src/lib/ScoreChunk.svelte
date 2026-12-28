<script module lang="ts">
  export const BEAT = 56
  /** Where beat 0 sits inside the first chunk. */
  export const LEAD = 30
  export const HEIGHT = 300
  export const CHUNK_BARS = 4
</script>

<script lang="ts">
  import { Renderer, Stave, StaveNote, Barline, TickContext } from 'vexflow'
  import { keyName } from './music'
  import { BEATS, type Bar } from './reading'

  let { bars, fifths, colors, first, scale }: {
    bars: Bar[]
    fifths: number
    /** Colours by "bar:clef:index", counting bars from the start of the piece. */
    colors: Record<string, string>
    /** Number of the first bar in this chunk. */
    first: number
    scale: number
  } = $props()
  let host: HTMLDivElement

  const width = CHUNK_BARS * 4 * BEAT

  function draw() {
    host.replaceChildren()
    const renderer = new Renderer(host, Renderer.Backends.SVG)
    renderer.resize(width, HEIGHT)
    const context = renderer.getContext()
    for (const [row, clef] of (['treble', 'bass'] as const).entries()) {
      // The first chunk's lines reach back to the clefs.
      const back = first === 0 ? 400 : 0
      const stave = new Stave(-back, 40 + row * 110, width + back)
      stave.setBegBarType(Barline.type.NONE).setEndBarType(Barline.type.NONE)
      stave.setContext(context).draw()
      bars.forEach((bar, b) => {
        let beat = b * 4
        bar[clef]?.forEach((event, index) => {
          const note = new StaveNote({
            clef,
            keys: event.notes.map((p) => `${p.letter.toLowerCase()}/${p.octave}`),
            duration: event.duration,
            autoStem: true,
          })
          const color = colors[`${first + b}:${clef}:${index}`]
          if (color) note.setStyle({ fillStyle: color, strokeStyle: color })
          note.setStave(stave)
          const column = new TickContext()
          column.addTickable(note)
          column.preFormat().setX(0)
          // Place the note exactly on its beat, so the scrolling speed is even.
          column.setX(LEAD + beat * BEAT - note.getAbsoluteX())
          note.setContext(context).draw()
          beat += BEATS[event.duration]
        })
      })
    }
    // Bar lines cross both staves, just before each downbeat.
    const top = new Stave(0, 40, width).setContext(context).getYForLine(0)
    const bottom = new Stave(0, 150, width).setContext(context).getYForLine(4)
    bars.forEach((_, b) => context.fillRect(LEAD + (b + 1) * 4 * BEAT - 22, top, 1, bottom - top))
    const svg = host.querySelector('svg')!
    svg.setAttribute('viewBox', `0 0 ${width} ${HEIGHT}`)
    // VexFlow gives its container a fixed size, so it gets one of its own to resize.
    host.style.width = host.style.height = '100%'
    svg.style.width = svg.style.height = '100%'
    svg.style.overflow = 'visible'
  }

  $effect(() => {
    void [JSON.stringify([bars, colors]), fifths, keyName(fifths)]
    document.fonts.ready.then(draw)
  })
</script>

<div
  class="chunk"
  style:left="{(first / CHUNK_BARS) * width * scale}px"
  style:width="{width * scale}px"
  style:height="{HEIGHT * scale}px"
>
  <div bind:this={host}></div>
</div>

<style>
  .chunk { position: absolute; top: 0; }
</style>
