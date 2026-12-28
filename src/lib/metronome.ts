/** Short clicks scheduled on the audio clock. */
export function createMetronome() {
  const audio = new AudioContext()
  return {
    click(delayMs: number, accent: boolean) {
      const at = audio.currentTime + Math.max(0, delayMs) / 1000
      const tone = audio.createOscillator()
      const volume = audio.createGain()
      tone.frequency.value = accent ? 1500 : 1000
      volume.gain.setValueAtTime(0.25, at)
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.05)
      tone.connect(volume).connect(audio.destination)
      tone.start(at)
      tone.stop(at + 0.06)
    },
    close: () => void audio.close(),
  }
}
