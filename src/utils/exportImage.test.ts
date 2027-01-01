import { describe, it, expect } from 'vitest'
import { gradientSvg, outputPixels, parseSide, pngHasProfile, previewSize, MAX_SIDE } from './exportImage'

describe('image size', () => {
  it('only accepts whole sizes a canvas can hold', () => {
    expect(parseSide('1200')).toBe(1200)
    expect(parseSide(99.6)).toBe(100)
    expect(parseSide(99999)).toBe(MAX_SIDE)
    for (const bad of ['', null, undefined, 0, -5, 'abc', NaN, Infinity]) expect(parseSide(bad)).toBeNull()
  })

  it('saves the preview at the density of the screen', () => {
    expect(outputPixels(previewSize(600, 337.5, 2))).toEqual({ width: 1200, height: 675 })
  })

  it('keeps the shape of a preview that is too big to save at full density', () => {
    expect(outputPixels(previewSize(2560, 1280, 3))).toEqual({ width: 4096, height: 2048 })
  })
})

describe('gradientSvg', () => {
  const background = 'linear-gradient(to right in oklch longer hue, red, 30%, blue)'
  const parse = (svg: string) => {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()
    return doc
  }

  it('hands the browser the exact CSS, after the fallback', () => {
    const doc = parse(gradientSvg({ background, fallback: 'linear-gradient(red, blue)', width: 300, height: 200, scale: 2 }))
    const style = doc.querySelector('div')!.getAttribute('style')!
    expect(style.endsWith(`background:linear-gradient(red, blue);background:${background}`)).toBe(true)
  })

  it('lays out in CSS pixels and rasterizes in image pixels, so px stops keep their size', () => {
    const svg = parse(gradientSvg({ background, width: 300, height: 200, scale: 2 })).documentElement
    expect(svg.getAttribute('width')).toBe('600')
    expect(svg.getAttribute('viewBox')).toBe('0 0 300 200')
    expect(svg.querySelector('div')!.getAttribute('style')).toContain('width:300px;height:200px')
  })

  it('stays well formed when a color holds markup characters', () => {
    const odd = 'linear-gradient("<&>", red)'
    const style = parse(gradientSvg({ background: odd, width: 1, height: 1, scale: 1 })).querySelector('div')!.getAttribute('style')
    expect(style).toContain(odd)
  })
})

describe('pngHasProfile', () => {
  const png = (...chunks: [string, number][]) => {
    const bytes = [137, 80, 78, 71, 13, 10, 26, 10]
    for (const [type, length] of chunks)
      bytes.push(0, 0, length >> 8, length & 255, ...[...type].map(c => c.charCodeAt(0)), ...Array(length + 4).fill(0))
    return new Uint8Array(bytes)
  }

  it('tells a profiled PNG from a plain sRGB one', () => {
    expect(pngHasProfile(png(['IHDR', 13], ['iCCP', 295], ['IDAT', 20]))).toBe(true)
    expect(pngHasProfile(png(['IHDR', 13], ['cICP', 4], ['IDAT', 20]))).toBe(true)
    expect(pngHasProfile(png(['IHDR', 13], ['sRGB', 1], ['IDAT', 20]))).toBe(false)
  })

  it('stops at the pixels and survives a cut-off file', () => {
    expect(pngHasProfile(png(['IHDR', 13], ['IDAT', 20], ['iCCP', 9]))).toBe(false)
    expect(pngHasProfile(png(['IHDR', 13]).slice(0, 20))).toBe(false)
    expect(pngHasProfile(new Uint8Array())).toBe(false)
  })
})
