<script lang="ts">
  import { onMount } from 'svelte'
  import type { Piece } from './db'

  let { piece }: { piece: Piece } = $props()
  let host: HTMLDivElement
  let failed = $state(false)

  onMount(() => {
    void (async () => {
      try {
        const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay')
        const sheet = new OpenSheetMusicDisplay(host, { autoResize: true, backend: 'svg' })
        await sheet.load(piece.data)
        sheet.render()
      } catch {
        failed = true
      }
    })()
  })
</script>

{#if failed}<p class="error">This sheet could not be drawn.</p>{/if}
<div class="paper sheet" bind:this={host}></div>

<style>
  .sheet { min-height: 300px; padding: 12px; }
</style>
