<script lang="ts">
  import { Accidental, Formatter, Renderer, Stave, StaveConnector, StaveNote, Voice } from 'vexflow'
  import { accidental, keyName, type Clef, type Pitch } from './music'

  export interface StaffNote {
    pitch: Pitch
    clef: Clef
    color?: string
  }

  let { notes, fifths }: { notes: StaffNote[]; fifths: number } = $props()
  let host: HTMLDivElement

  const WIDTH = 360
  const HEIGHT = 300

  function chord(clef: Clef) {
    const own = notes.filter((n) => n.clef === clef).sort((a, b) => a.pitch.midi - b.pitch.midi)
    if (!own.length) {
      const rest = new StaveNote({ clef, keys: [clef === 'treble' ? 'b/4' : 'd/3'], duration: 'wr' })
      rest.setStyle({ fillStyle: 'transparent', strokeStyle: 'transparent' })
      return rest
    }
    const note = new StaveNote({
      clef,
      keys: own.map((n) => `${n.pitch.letter.toLowerCase()}/${n.pitch.octave}`),
      duration: 'w',
    })
    own.forEach((n, i) => {
      const sign = accidental(n.pitch, fifths)
      if (sign) note.addModifier(new Accidental(sign), i)
      if (n.color) note.setKeyStyle(i, { fillStyle: n.color, strokeStyle: n.color })
    })
    return note
  }

  function draw() {
    host.replaceChildren()
    const renderer = new Renderer(host, Renderer.Backends.SVG)
    renderer.resize(WIDTH, HEIGHT)
    const context = renderer.getContext()
    const staves = (['treble', 'bass'] as const).map((clef, i) => {
      const stave = new Stave(30, 40 + i * 110, WIDTH - 40)
      stave.addClef(clef).addKeySignature(keyName(fifths))
      return { clef, stave }
    })
    // Both staves start their notes at the same x, whatever their key signatures take.
    const start = Math.max(...staves.map((s) => s.stave.getNoteStartX()))
    for (const { clef, stave } of staves) {
      stave.setNoteStartX(start)
      stave.setContext(context).draw()
      const voice = new Voice({ numBeats: 4, beatValue: 4 }).addTickables([chord(clef)])
      new Formatter().joinVoices([voice]).format([voice], WIDTH - start - 60)
      voice.draw(context, stave)
    }
    for (const type of ['brace', 'singleLeft', 'singleRight'] as const) {
      new StaveConnector(staves[0].stave, staves[1].stave).setType(type).setContext(context).draw()
    }
    const svg = host.querySelector('svg')!
    svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`)
    svg.style.width = '100%'
    svg.style.height = '100%'
  }

  $effect(() => {
    void [notes, fifths]
    document.fonts.ready.then(draw)
  })
</script>

<div class="staff" bind:this={host}></div>

<style>
  .staff {
    width: min(100%, 560px);
    aspect-ratio: 360 / 300;
    margin: 0 auto;
    background: #fff;
    border-radius: 12px;
  }
</style>
