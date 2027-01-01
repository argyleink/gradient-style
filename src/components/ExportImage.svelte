<script lang="ts">
  import { onDestroy } from 'svelte'
  import { tooltip } from 'svooltip'
  import { canSaveWide, exportImage, outputPixels, parseSide, previewSize, MAX_SIDE } from '../utils/exportImage'
  import type { ExportedImage, ImageSize } from '../utils/exportImage'

  let { background, fallback, grain = 0, hdr = true, boxWidth, boxHeight }: {
    background: string, fallback: string, grain?: number, hdr?: boolean, boxWidth?: number, boxHeight?: number
  } = $props()

  const PRESETS = [
    { name: 'Full HD', width: 1920, height: 1080 },
    { name: '4K', width: 3840, height: 2160 },
    { name: 'Phone', width: 1080, height: 1920 },
    { name: 'Square', width: 1080, height: 1080 },
    { name: 'Social card', width: 1200, height: 630 },
  ]

  let dialog: HTMLDialogElement
  let open = $state(false)
  let choice: 'preview' | 'custom' | number = $state('preview')
  let customWidth: number | null = $state(1600)
  let customHeight: number | null = $state(900)
  let density = $state(1)

  let wideSupported = $state(false)
  let wideScreen = $state(false)
  // null until picked: follow the screen, so the file looks like the preview
  let pickedColor: 'srgb' | 'p3' | null = $state(null)
  const color = $derived(pickedColor ?? (wideScreen ? 'p3' : 'srgb'))
  const wide = $derived(hdr && wideSupported && color === 'p3')

  let result = $state<ExportedImage | null>(null)
  let url = $state('')
  let error = $state('')
  let busy = $state(false)

  const onScreen = $derived(previewSize(boxWidth || 1, boxHeight || 1, density))
  const size: ImageSize | null = $derived.by(() => {
    if (choice === 'preview') return onScreen
    if (choice !== 'custom') return { ...PRESETS[choice], scale: 1 }
    const width = parseSide(customWidth)
    const height = parseSide(customHeight)
    return width && height ? { width, height, scale: 1 } : null
  })

  const dimensions = ({ width, height }: { width: number, height: number }) => `${width} × ${height}`

  async function show() {
    density = window.devicePixelRatio || 1
    wideScreen = window.matchMedia('(color-gamut: p3)').matches
    result = null
    dialog.showModal()
    wideSupported = await canSaveWide()
    open = dialog.open
  }

  // The picture in the dialog is the file itself, so make it again whenever anything changes.
  $effect(() => {
    if (!open || !size) return
    const options = {
      ...size,
      background: hdr ? background : fallback,
      fallback,
      grain,
      wide,
    }
    let stale = false
    busy = true
    error = ''
    const timer = setTimeout(async () => {
      try {
        const image = await exportImage(options)
        if (stale) return
        if (url) URL.revokeObjectURL(url)
        url = URL.createObjectURL(image.blob)
        result = image
      }
      catch (e) {
        if (stale) return
        console.warn('Image export failed:', e)
        result = null
        error = "Your browser couldn't make this image. Try a smaller size."
      }
      busy = false
    }, 120)
    return () => { stale = true; clearTimeout(timer) }
  })

  onDestroy(() => { if (url) URL.revokeObjectURL(url) })

  // the finished file, or null while it is out of date
  const ready = $derived(size && !busy ? result : null)

  const fileSize = (bytes: number) => bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`

  const status = $derived.by(() => {
    if (!size) return `Enter a width and height from 1 to ${MAX_SIDE}.`
    if (error) return error
    if (!ready) return 'Making the image…'
    return `${dimensions(ready)} PNG, ${ready.wide ? 'Display P3' : 'sRGB'}, ${fileSize(ready.blob.size)}`
  })

  const note = $derived.by(() => {
    if (!hdr) return 'HDR is off in the preview, so this is the classic sRGB gradient.'
    if (!wide) return 'Colors more vivid than sRGB are clipped. Works in every app.'
    return wideScreen
      ? 'Colors more vivid than Display P3 are clipped.'
      : 'Saves more color than this screen can show. Blended layers can look a little different from the preview.'
  })

  function save(event: SubmitEvent) {
    event.preventDefault()
    if (!ready) return
    const link = document.createElement('a')
    link.href = url
    link.download = `gradient-${ready.width}x${ready.height}.png`
    link.click()
    dialog.close()
  }
</script>

<button class="export-btn" onclick={show} aria-haspopup="dialog" use:tooltip={{content: 'Save as image'}}>
  <span class="sr-only">Save as image</span>
  <svg aria-hidden="true" viewBox="0 0 24 24">
    <path fill="currentColor" d="M12 15.575q-.2 0-.375-.063t-.325-.212l-3.6-3.6q-.3-.3-.288-.7t.288-.7q.3-.3.713-.312t.712.287L11 12.15V5q0-.425.288-.713T12 4q.425 0 .713.288T13 5v7.15l1.875-1.875q.3-.3.713-.288t.712.313q.275.3.288.7t-.288.7l-3.6 3.6q-.15.15-.325.213t-.375.062M6 20q-.825 0-1.412-.587T4 18v-2q0-.425.288-.712T5 15q.425 0 .713.288T6 16v2h12v-2q0-.425.288-.712T19 15q.425 0 .713.288T20 16v2q0 .825-.587 1.413T18 20z"/>
  </svg>
</button>

<dialog
  bind:this={dialog!}
  class="push-z export-dialog"
  closedby="any"
  aria-labelledby="export-image-title"
  onclose={() => open = false}
>
  <section>
    <form onsubmit={save} novalidate>
      <h2 id="export-image-title">Save as image</h2>

      <div class="picture" aria-busy={busy}>
        {#if url}
          <img src={url} alt="The gradient as it will be saved" class={{ stale: !ready }}>
        {/if}
      </div>

      <div class="sizes">
        <label for="export-size">Size</label>
        <!-- svelte-ignore a11y_autofocus -->
        <select id="export-size" autofocus bind:value={choice}>
          <option value="preview">Same as preview, {dimensions(outputPixels(onScreen))}</option>
          {#each PRESETS as preset, i}
            <option value={i}>{preset.name}, {dimensions(preset)}</option>
          {/each}
          <option value="custom">Custom</option>
        </select>
      </div>

      {#if choice === 'custom'}
        <div class="sizes">
          <div class="side">
            <label for="export-width">Width</label>
            <input id="export-width" type="number" inputmode="numeric" min="1" max={MAX_SIDE} step="1" required bind:value={customWidth} onchange={() => customWidth = parseSide(customWidth)}>
          </div>
          <div class="side">
            <label for="export-height">Height</label>
            <input id="export-height" type="number" inputmode="numeric" min="1" max={MAX_SIDE} step="1" required bind:value={customHeight} onchange={() => customHeight = parseSide(customHeight)}>
          </div>
        </div>
      {/if}

      {#if hdr && wideSupported}
        <div class="sizes">
          <label for="export-color">Color</label>
          <select id="export-color" bind:value={() => color, (value) => pickedColor = value}>
            <option value="srgb">sRGB</option>
            <option value="p3">Display P3, wide gamut</option>
          </select>
        </div>
      {/if}

      <div class="about">
        <p role="status">{status}</p>
        <p>{note}</p>
      </div>

      <div class="actions">
        <button type="button" onclick={() => dialog.close()}>Cancel</button>
        <button type="submit" class="primary" aria-disabled={!ready}>Save PNG</button>
      </div>
    </form>
  </section>
</dialog>

<style>
  /* matches the undo and redo buttons it sits beside */
  .export-btn {
    inline-size: var(--size-7);
    aspect-ratio: 1;
    padding: 0;
    border: none;
    border-radius: var(--radius-round);
    display: grid;
    place-items: center;
    color: var(--text-2);
    box-shadow: 0 0 0 var(--_highlight-size) var(--_highlight);

    --_bg: transparent;
  }

  .export-btn > svg {
    inline-size: var(--size-5);
    block-size: var(--size-5);
  }

  .export-btn:is(:hover, :focus-visible) {
    color: var(--text-1);
  }

  /* the open/close motion comes from dialog.push-z in GradientImportDialog */
  .export-dialog > section {
    aspect-ratio: auto;
    max-block-size: 90dvh;
    overflow-y: auto;
  }

  h2 {
    margin: 0;
    font-size: var(--font-size-2);
  }

  .picture {
    display: grid;
    place-items: center;
    /* gives way first on short screens, so Save stays in reach */
    block-size: clamp(var(--size-10), 100dvh - 30rem, var(--size-13));
  }

  img {
    min-block-size: 0;
    max-inline-size: 100%;
    max-block-size: 100%;
    border-radius: var(--radius-2);
    background: var(--gradient-checkerboard);
  }

  img.stale {
    opacity: .5;
  }

  .sizes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--size-2) var(--size-3);
  }

  .side {
    display: flex;
    align-items: center;
    gap: var(--size-2);
  }

  .side > input {
    inline-size: 9ch;
  }

  .about {
    display: grid;
    gap: var(--size-1);
    font-size: var(--font-size-0);
    color: var(--text-2);
  }

  .about > p {
    max-inline-size: none;
  }

  .about > [role="status"] {
    color: var(--text-1);
    font-variant-numeric: tabular-nums;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--size-2);
  }

  .actions > button {
    min-block-size: 40px;
    padding-inline: var(--size-3);
    border-radius: var(--radius-2);
    border: 1px solid var(--surface-3);
  }

  .actions > .primary {
    background: var(--indigo-6);
    color: white;
    border-color: var(--indigo-6);
  }

  .actions > .primary[aria-disabled="true"] {
    background: var(--surface-3);
    color: var(--text-2);
    border-color: var(--surface-3);
  }

  @media (prefers-reduced-motion: no-preference) {
    img {
      transition: opacity .2s var(--ease-2);
    }
  }
</style>
