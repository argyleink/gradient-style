<script>
  import {gradient_space} from '../store/gradient.ts'
  import { tooltip } from 'svooltip'
  import { sdrSpaceNotice } from '../utils/colorspace'

  // hd mirrors the preview's HDR switch. With it off the preview draws the
  // classic sRGB fallback, so a color space change there is only approximated:
  // say so, and offer the way back (#47).
  let { hd = $bindable(true) } = $props()
  let changedWhileSdr = $state(false)
  /** @type {HTMLSelectElement | undefined} */
  let select = $state()

  $effect(() => { if (hd) changedWhileSdr = false })

  let sdrNotice = $derived(sdrSpaceNotice(hd, changedWhileSdr, $gradient_space))

  /** @param {Event & { currentTarget: HTMLSelectElement }} e */
  function pickSpace(e) {
    $gradient_space = e.currentTarget.value
    if (!hd) changedWhileSdr = true
  }

  function turnOnHdr() {
    hd = true
    select?.focus()
  }
</script>

<fieldset class="control-set gradient-colorspace">
  <div class="label-select-combo">
    <label for="in-colorspace">
      <a target="_blank" class="mini-link" href="https://developer.chrome.com/articles/high-definition-css-color-guide/" use:tooltip={{content: "Click to learn more about CSS color spaces"}}>
        <button class="info-icon" >
          <span class="sr-only">Learn more about color spaces</span>
          <svg width="32" height="32" viewBox="0 0 24 24">
            <path fill="currentColor" d="M12 17q.425 0 .713-.288T13 16v-4q0-.425-.288-.713T12 11q-.425 0-.713.288T11 12v4q0 .425.288.713T12 17Zm0-8q.425 0 .713-.288T13 8q0-.425-.288-.713T12 7q-.425 0-.713.288T11 8q0 .425.288.713T12 9Zm0 13q-2.075 0-3.9-.788t-3.175-2.137q-1.35-1.35-2.137-3.175T2 12q0-2.075.788-3.9t2.137-3.175q1.35-1.35 3.175-2.137T12 2q2.075 0 3.9.788t3.175 2.137q1.35 1.35 2.138 3.175T22 12q0 2.075-.788 3.9t-2.137 3.175q-1.35 1.35-3.175 2.138T12 22Zm0-2q3.35 0 5.675-2.325T20 12q0-3.35-2.325-5.675T12 4Q8.65 4 6.325 6.325T4 12q0 3.35 2.325 5.675T12 20Zm0-8Z"/>
          </svg>
        </button>
      </a>
      Color Space
    </label>
    <select name="colorspace" id="in-colorspace" bind:this={select} bind:value={$gradient_space} oninput={pickSpace} aria-describedby="sdr-colorspace-notice"> 
      <button>
        <selectedcontent></selectedcontent>
      </button>
      <optgroup label="Default">
        <option selected>oklab</option>
      </optgroup>
      <optgroup label="Cylinderical">
        <option>lch</option> 
        <option>oklch</option>
        <option>hsl</option>
        <option>hwb</option>
      </optgroup>
      <optgroup label="Cartesian">
        <option>lab</option>
        <option>srgb</option>
        <option>srgb-linear</option>
        <option>xyz</option>
        <option>display-p3</option>
        <option>a98-rgb</option>
        <option>prophoto-rgb</option>
        <option>rec2020</option>
      </optgroup>
    </select>
  </div>
  <div class="sdr-notice" class:visible={sdrNotice}>
    <p id="sdr-colorspace-notice" role="status">{sdrNotice}</p>
    {#if sdrNotice}
      <button type="button" class="sdr-notice-action" onclick={turnOnHdr}>Turn on HDR</button>
    {/if}
  </div>
</fieldset>

<style>
  .gradient-colorspace {
    padding-block-start: 0;
    padding-inline: var(--size-3);
  }

  .label-select-combo > label {
    display: flex;
    align-items: center;
    gap: var(--size-2);
  }

  .info-icon {
    padding: 0;
    border-radius: var(--radius-round);
    aspect-ratio: var(--ratio-square);
    box-shadow: 0 0 0 var(--_highlight-size) var(--_highlight);

    --_bg: transparent;
    --_icon-size: var(--size-4);
    --_border: none;
  }

  /* the status line stays in the tree (empty) so screen readers announce it
     when the text arrives; only the box styling comes and goes */
  .sdr-notice.visible {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--size-2);
    margin-block-start: var(--size-2);
    padding: var(--size-2) var(--size-3);
    border-radius: var(--radius-2);
    border-inline-start: 3px solid var(--yellow-5);
    background: color-mix(in oklab, var(--yellow-5) 12%, transparent);
    font-size: var(--font-size-0);
    line-height: var(--font-lineheight-3);
  }

  .sdr-notice p {
    margin: 0;
    max-inline-size: none;
  }

  .sdr-notice-action {
    font-size: var(--font-size-0);
    padding-block: var(--size-1);
    padding-inline: var(--size-2);
    white-space: nowrap;
  }

  .mini-link {
    color: inherit;
    padding: 0;
    margin: 0;
    line-height: 0;
    border-radius: var(--radius-round);
  }
</style>