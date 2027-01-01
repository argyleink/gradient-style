/**
 * Saves the gradient as a PNG by letting the browser paint its own CSS: the `background`
 * goes on a <div> in an SVG <foreignObject>, and that SVG is drawn to a canvas. Color spaces,
 * hue paths, hints, repeats and layers all match the page because the same engine draws them.
 */
import { grainLayer } from './grain'

/** 4096 × 4096 is also the largest canvas iOS Safari allows. */
export const MAX_SIDE = 4096

export type ImageSize = {
  /** CSS pixels: what `px` stops and the grain tile are measured in */
  width: number
  height: number
  /** image pixels per CSS pixel */
  scale: number
}

export type ExportOptions = ImageSize & {
  /** `background` value without the grain layer */
  background: string
  /** painted instead by a browser that can't parse `background` */
  fallback?: string
  grain?: number
  /** ask for a Display P3 file; browsers without P3 canvas write sRGB */
  wide?: boolean
}

export type ExportedImage = { blob: Blob, width: number, height: number, wide: boolean }

/** Whole number from 1 to MAX_SIDE, or null for anything that isn't a size. */
export function parseSide(value: unknown): number | null {
  if (value === '' || value == null) return null
  const n = Math.round(Number(value))
  return Number.isFinite(n) && n >= 1 ? Math.min(MAX_SIDE, n) : null
}

/** The on-screen box at the screen's own pixel density, scaled down if it would be too big. */
export function previewSize(width: number, height: number, density = 1): ImageSize {
  return { width, height, scale: Math.min(density, MAX_SIDE / width, MAX_SIDE / height) }
}

export function outputPixels({ width, height, scale }: ImageSize) {
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

const escapeAttribute = (value: string) => value
  .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function gradientSvg({ background, fallback, ...size }: ExportOptions): string {
  const out = outputPixels(size)
  const style = `width:${size.width}px;height:${size.height}px;` +
    (fallback ? `background:${fallback};` : '') + `background:${background}`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${out.width}" height="${out.height}" viewBox="0 0 ${size.width} ${size.height}" preserveAspectRatio="none">` +
    `<foreignObject width="${size.width}" height="${size.height}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="${escapeAttribute(style)}"></div>` +
    `</foreignObject></svg>`
}

/** True when a PNG carries a color profile, i.e. it isn't plain sRGB. */
export function pngHasProfile(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // signature, then chunks of [length, type, data, crc]; profiles come before the pixels
  for (let at = 8; at + 8 <= bytes.length; at += 12 + view.getUint32(at)) {
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8))
    if (type === 'iCCP' || type === 'cICP') return true
    if (type === 'IDAT') return false
  }
  return false
}

const toPng = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'))

const hasProfile = async (png: Blob) =>
  pngHasProfile(new Uint8Array(await png.slice(0, 8192).arrayBuffer()))

/** Whether this browser really writes Display P3 files: asked of a 1px PNG, not guessed. */
export async function canSaveWide(): Promise<boolean> {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    // painted on, because Chromium writes an untouched canvas without its profile
    canvas.getContext('2d', { colorSpace: 'display-p3' })?.fillRect(0, 0, 1, 1)
    const png = await toPng(canvas)
    return !!png && await hasProfile(png)
  }
  catch {
    return false
  }
}

async function loadImage(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export async function exportImage(options: ExportOptions): Promise<ExportedImage> {
  const { width, height } = outputPixels(options)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { colorSpace: options.wide ? 'display-p3' : 'srgb' })
  if (!context) throw new Error('No 2D canvas')

  // a data: URL, not a blob: one, which would taint the canvas in Chromium
  const gradient = await loadImage('data:image/svg+xml,' + encodeURIComponent(gradientSvg(options)))
  context.drawImage(gradient, 0, 0, width, height)

  // drawn as its own image: Safari can rasterize an SVG before the images inside it have loaded
  const grain = grainLayer(options.grain)
  if (grain) {
    const tile = await loadImage(grain.slice('url("'.length, -'")'.length))
    const sizeX = tile.naturalWidth * options.scale
    const sizeY = tile.naturalHeight * options.scale
    for (let y = 0; y < height; y += sizeY)
      for (let x = 0; x < width; x += sizeX)
        context.drawImage(tile, x, y, sizeX, sizeY)
  }

  const blob = await toPng(canvas)
  if (!blob) throw new Error('The canvas could not be encoded')
  return { blob, width, height, wide: await hasProfile(blob) }
}
