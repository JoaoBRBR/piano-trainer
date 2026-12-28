<script module lang="ts">
  import type { Pitch } from './music'
  import type { Duration } from './reading'

  export interface StaffEvent {
    duration: Duration
    notes: { pitch: Pitch; color?: string }[]
  }

  export type StaffBar = { treble?: StaffEvent[]; bass?: StaffEvent[] }
</script>

<script lang="ts">
  import {
    Accidental, BarNote, Formatter, GhostNote, Renderer, Stave, StaveConnector, StaveNote, Voice,
    type Tickable,
  } from 'vexflow'
  import { accidental, keyName, type Clef } from './music'

  let { bars = [], fifths = 0 }: { bars?: StaffBar[]; fifths?: number } = $props()
  let host: HTMLDivElement

  const HEIGHT = 300

  // Room for each bar depends on its busiest hand.
  const noteRoom = $derived(
    bars.reduce((sum, b) => sum + 25 + 48 * Math.max(1, b.treble?.length ?? 0, b.bass?.length ?? 0), 0),
  )
  const width = $derived(Math.max(360, noteRoom + 130))

  function tickable(clef: Clef, event: StaffEvent): Tickable {
    if (!event.notes.length) return new GhostNote({ duration: event.duration })
    const sorted = [...event.notes].sort((a, b) => a.pitch.midi - b.pitch.midi)
    const note = new StaveNote({
      clef,
      keys: sorted.map((n) => `${n.pitch.letter.toLowerCase()}/${n.pitch.octave}`),
      duration: event.duration,
      autoStem: true,
    })
    sorted.forEach((n, i) => {
      const sign = accidental(n.pitch, fifths)
      if (sign) note.addModifier(new Accidental(sign), i)
      if (n.color) note.setKeyStyle(i, { fillStyle: n.color, strokeStyle: n.color })
    })
    return note
  }

  function voice(clef: Clef) {
    const all = bars.length ? bars : [{}]
    const tickables = all.flatMap((bar: StaffBar, i) => {
      // An empty hand keeps the other hand's rhythm, so the bar lines stay aligned.
      const other = bar[clef === 'treble' ? 'bass' : 'treble']
      const silent = (other?.length ? other : [{ duration: 'w' as const }]).map((e) => ({ duration: e.duration, notes: [] }))
      const events: StaffEvent[] = bar[clef]?.length ? bar[clef]! : silent
      const own = events.map((e) => tickable(clef, e))
      return i ? [new BarNote(), ...own] : own
    })
    return new Voice({ numBeats: 4, beatValue: 4 }).setStrict(false).addTickables(tickables)
  }

  function draw() {
    host.replaceChildren()
    const renderer = new Renderer(host, Renderer.Backends.SVG)
    renderer.resize(width, HEIGHT)
    const context = renderer.getContext()
    const staves = (['treble', 'bass'] as const).map((clef, i) => {
      const stave = new Stave(30, 40 + i * 110, width - 40)
      stave.addClef(clef).addKeySignature(keyName(fifths))
      return { clef, stave }
    })
    // Both staves start their notes at the same x, whatever their key signatures take.
    const start = Math.max(...staves.map((s) => s.stave.getNoteStartX()))
    for (const { stave } of staves) {
      stave.setNoteStartX(start)
      stave.setContext(context).draw()
    }
    const voices = staves.map((s) => voice(s.clef))
    const formatter = new Formatter()
    voices.forEach((v) => formatter.joinVoices([v]))
    formatter.format(voices, width - start - 40)
    voices.forEach((v, i) => v.draw(context, staves[i].stave))
    for (const type of ['brace', 'singleLeft', 'singleRight'] as const) {
      new StaveConnector(staves[0].stave, staves[1].stave).setType(type).setContext(context).draw()
    }
    const svg = host.querySelector('svg')!
    svg.setAttribute('viewBox', `0 0 ${width} ${HEIGHT}`)
    // VexFlow gives its container a fixed size, so it gets one of its own to resize.
    host.style.width = host.style.height = '100%'
    svg.style.width = svg.style.height = '100%'
  }

  $effect(() => {
    // Read the props here so the staff is redrawn when they change.
    void [JSON.stringify(bars), fifths]
    document.fonts.ready.then(draw)
  })
</script>

<div
  class="staff paper"
  style:max-width="{width * 1.3}px"
  style:aspect-ratio="{width} / {HEIGHT}"
>
  <div bind:this={host}></div>
</div>

<style>
  .staff {
    width: 100%;
    margin: 0 auto;
  }
</style>
