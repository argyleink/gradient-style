import { describe, it, expect, beforeEach } from 'vitest'
import { get } from 'svelte/store'
import { parseGradient, parseMultipleGradients } from './parseGradient'
import { applyParsedToStores, defaultSpace, defaultShape } from './importGradient'
import { gradient_space, gradient_interpolation } from '../store/gradient'
import { radial_shape, radial_size } from '../store/radial'

// Whatever pasted CSS leaves out must import as the CSS default, not as whatever the editor
// held before (a `longer hue` preset turned a pasted `in oklch` gradient into a rainbow).
const load = (css: string) => applyParsedToStores(parseGradient(css))

beforeEach(() => {
  gradient_space.set('oklch')
  gradient_interpolation.set('longer')
  radial_shape.set('circle')
  radial_size.set('closest-side')
})

describe('import: omitted interpolation gets the CSS default', () => {
  it('`in <space>` with no hue method is shorter hue', () => {
    load('linear-gradient(in oklch, red, blue)')
    expect(get(gradient_space)).toBe('oklch')
    expect(get(gradient_interpolation)).toBe('shorter')
    load('linear-gradient(in hsl, red, blue)')
    expect(get(gradient_interpolation)).toBe('shorter')
  })

  it('an explicit hue method is kept', () => {
    load('linear-gradient(in hwb decreasing hue, red, blue)')
    expect(get(gradient_space)).toBe('hwb')
    expect(get(gradient_interpolation)).toBe('decreasing')
  })

  it('no `in`, legacy sRGB colors only: sRGB, like browsers draw it', () => {
    for (const css of [
      'linear-gradient(red, blue)',
      'linear-gradient(#f00a, transparent)',
      'linear-gradient(rgb(255 0 0 / 50%), rgba(0,0,255,.5), hsl(200deg 50% 50%), hwb(10 20% 30%))',
    ]) {
      load(css)
      expect(get(gradient_space), css).toBe('srgb')
      expect(get(gradient_interpolation), css).toBe('shorter')
    }
  })

  it('no `in`, any modern color syntax: Oklab', () => {
    load('linear-gradient(red, oklch(45% 0.31 264))')
    expect(get(gradient_space)).toBe('oklab')
    load('conic-gradient(from 90deg, color(display-p3 1 0 0), lab(50% 40 20))')
    expect(get(gradient_space)).toBe('oklab')
    load('linear-gradient(hsl(none 100% 50%), blue)')
    expect(get(gradient_space)).toBe('oklab')
  })

  it('xyz-d65 lands on the picker\'s xyz', () => {
    load('linear-gradient(in xyz-d65, red, blue)')
    expect(get(gradient_space)).toBe('xyz')
  })

  it('defaultSpace looks at stops only, not hints', () => {
    const { stops } = parseGradient('linear-gradient(red, 30%, blue)')
    expect(defaultSpace({ stops })).toBe('srgb')
  })
})

describe('import: radial shape and size defaults', () => {
  it('no shape and no size is a farthest-corner ellipse', () => {
    load('radial-gradient(red, blue)')
    expect(get(radial_shape)).toBe('ellipse')
    expect(get(radial_size)).toBe('farthest-corner')
  })

  it('no shape with a size keyword is an ellipse', () => {
    load('radial-gradient(closest-side at top, red, blue)')
    expect(get(radial_shape)).toBe('ellipse')
    expect(get(radial_size)).toBe('closest-side')
  })

  it('no shape with one length is a circle', () => {
    load('radial-gradient(50px, red, blue)')
    expect(get(radial_shape)).toBe('circle')
    expect(get(radial_size)).toBe('50px')
  })

  it('a two-value size stays two values (was cut to `30% circle`, invalid CSS)', () => {
    load('radial-gradient(50% 30%, red, blue)')
    expect(get(radial_shape)).toBe('ellipse')
    expect(get(radial_size)).toBe('50% 30%')
    load('radial-gradient(ellipse 4em 20px at 10% 10%, red, blue)')
    expect(get(radial_size)).toBe('4em 20px')
  })

  it('an explicit shape is kept', () => {
    load('radial-gradient(circle at top, red, blue)')
    expect(get(radial_shape)).toBe('circle')
    expect(defaultShape('closest-corner')).toBe('ellipse')
    expect(defaultShape('20%')).toBe('ellipse')
  })
})

describe('import: pasted declarations, not just the bare function', () => {
  it('finds the gradient inside a DevTools / stylesheet declaration', () => {
    for (const css of [
      'background: linear-gradient(to right, red, blue);',
      'background-image: linear-gradient(to right, red, blue) !important;',
      '  BACKGROUND-IMAGE:linear-gradient(to right, red, blue)',
    ]) {
      const [g] = parseMultipleGradients(css)
      expect(g?.type, css).toBe('linear')
      expect(g.linear?.angleKeyword, css).toBe('to right')
      expect(g.stops.filter(s => s.kind === 'stop').length, css).toBe(2)
    }
  })

  it('keeps every gradient layer of a background shorthand, skipping urls and colors', () => {
    const gs = parseMultipleGradients('background: url(a.png), radial-gradient(circle, red, blue) no-repeat, repeating-conic-gradient(red 0 10deg, blue 10deg 20deg) 0 0 / 20px 20px, #fff;')
    expect(gs.map(g => [g.type, !!g.repeating])).toEqual([['radial', false], ['conic', true]])
  })

  it('a name that only ends in -gradient( is not a gradient', () => {
    expect(parseMultipleGradients('background: my-linear-gradient(red, blue)')).toEqual([])
  })

  it('an unclosed gradient still reports the parse error', () => {
    expect(() => parseGradient('linear-gradient(red, blue')).toThrow(/closing/)
  })
})
