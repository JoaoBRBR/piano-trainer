<script lang="ts">
  import { onMount } from 'svelte'
  import { db, type Piece } from './db'
  import { app } from './input.svelte'
  import PieceView from './PieceView.svelte'

  let pieces = $state<Piece[]>([])
  let open = $state<Piece | null>(null)
  let message = $state('')
  let busy = $state(false)

  const refresh = () =>
    db.pieces.orderBy('added').reverse().toArray().then(
      (all) => (pieces = all),
      () => (app.saveError = true),
    )
  onMount(() => void refresh())

  async function importFiles(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const files = [...(input.files ?? [])]
    input.value = ''
    if (!files.length) return
    busy = true
    message = ''
    const failed: string[] = []
    // Loaded only when needed, as it is large.
    const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay')
    for (const file of files) {
      try {
        const data = /\.mxl$/i.test(file.name) ? new Blob([await file.arrayBuffer()]) : await file.text()
        // Reading it now rejects broken files before they reach the list.
        const reader = new OpenSheetMusicDisplay(document.createElement('div'))
        await reader.load(data)
        await db.pieces.add({
          title: reader.Sheet.TitleString || file.name.replace(/\.[^.]+$/, ''),
          composer: reader.Sheet.ComposerString ?? '',
          added: Date.now(),
          data,
        })
      } catch {
        failed.push(file.name)
      }
    }
    busy = false
    if (failed.length) message = `Could not read: ${failed.join(', ')}. Use MusicXML (.musicxml, .xml or .mxl).`
    await refresh()
  }

  async function remove(piece: Piece) {
    if (!confirm(`Remove "${piece.title}" from your music?`)) return
    await db.pieces.delete(piece.id!)
    await refresh()
  }
</script>

{#if open}
  <p class="hint"><button onclick={() => (open = null)}>← All music</button></p>
  <PieceView piece={open} />
{:else}
  <p class="hint">
    <label class="button primary">
      {busy ? 'Reading…' : 'Import MusicXML'}
      <input type="file" accept=".musicxml,.xml,.mxl" multiple onchange={importFiles} disabled={busy} hidden />
    </label>
  </p>
  {#if message}<p class="error">{message}</p>{/if}
  {#if pieces.length}
    <ul>
      {#each pieces as piece (piece.id)}
        <li>
          <button class="title" onclick={() => (open = piece)}>
            <strong>{piece.title}</strong>
            <span>{piece.composer || 'Unknown composer'} · added {new Date(piece.added).toLocaleDateString()}</span>
          </button>
          <button onclick={() => remove(piece)}>Remove</button>
        </li>
      {/each}
    </ul>
  {:else}
    <div class="paper empty">
      No music yet. Export a piece as MusicXML, for example from MuseScore, and import it here.
    </div>
  {/if}
{/if}

<style>
  ul { list-style: none; margin: 0 auto; padding: 0; width: min(100%, 720px); }
  li { display: flex; gap: 12px; align-items: center; border-bottom: 1px solid var(--rule); padding: 6px 0; }
  .title { flex: 1; display: flex; flex-direction: column; align-items: start; border: 0; background: none; padding: 8px 4px; }
  span { color: var(--faded); font-size: 0.85em; }
</style>
