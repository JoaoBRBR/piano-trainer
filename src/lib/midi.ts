export type NoteHandler = (midi: number, on: boolean, time: number) => void

export interface MidiStatus {
  state: 'unsupported' | 'denied' | 'ready'
  devices: string[]
}

/** Listens to every connected MIDI input, including ones plugged in later. */
export async function connectMidi(onNote: NoteHandler, onStatus: (s: MidiStatus) => void) {
  if (!navigator.requestMIDIAccess) {
    onStatus({ state: 'unsupported', devices: [] })
    return
  }
  let access: MIDIAccess
  try {
    access = await navigator.requestMIDIAccess()
  } catch {
    onStatus({ state: 'denied', devices: [] })
    return
  }
  const attach = () => {
    const devices: string[] = []
    for (const input of access.inputs.values()) {
      // Linux's virtual loopback port is not a keyboard.
      if (input.state !== 'connected' || input.name?.startsWith('Midi Through')) continue
      devices.push(input.name ?? 'MIDI device')
      input.onmidimessage = (e) => {
        if (!e.data) return
        const [status, note, velocity] = e.data
        const type = status & 0xf0
        if (type === 0x90 && velocity > 0) onNote(note, true, e.timeStamp)
        else if (type === 0x80 || type === 0x90) onNote(note, false, e.timeStamp)
      }
    }
    onStatus({ state: 'ready', devices })
  }
  access.onstatechange = attach
  attach()
}
