<script lang="ts">
  import { held } from './input.svelte'
  import { KEY_SIGNATURES, spell } from './music'
  import Staff, { type StaffBar } from './Staff.svelte'

  let fifths = $state(0)

  const bars = $derived.by((): StaffBar[] => {
    const notes = [...held].map((m) => ({ midi: m, pitch: spell(m, fifths) }))
    return [{
      treble: [{ duration: 'w', notes: notes.filter((n) => n.midi >= 60) }],
      bass: [{ duration: 'w', notes: notes.filter((n) => n.midi < 60) }],
    }]
  })
</script>

<div class="controls">
  <label>Key
    <select bind:value={fifths}>
      {#each KEY_SIGNATURES as k (k.fifths)}<option value={k.fifths}>{k.name} major</option>{/each}
    </select>
  </label>
</div>
<p class="hint">Play anything and see it written.</p>
<Staff {bars} {fifths} />
