import { describe, it, expect, vi } from 'vitest'
import { get } from 'svelte/store'

// jsdom can't compute color-mix() or relative colors, so stand in for the browser here
const computed: Record<string, string> = {
  'color-mix(in oklab, red, blue)': 'oklab(0.539985 0.0962 -0.0928)',
  'oklch(from red l c calc(h + 90))': 'oklch(0.627966 0.257704 119.234)',
}
vi.mock('../utils/resolveColor', () => ({ resolveColor: (c: string) => computed[c] ?? null }))

import { parseGradient, parseMultipleGradients, ParseError } from './parseGradient'
import { applyParsedToStores } from './importGradient'
import { gradient_stops, gradient_space } from '../store/gradient'
import { linear_angle } from '../store/linear'
import { conic_angle } from '../store/conic'

const load = (css: string) => applyParsedToStores(parseMultipleGradients(css)[0])
const colors = (css: string) => parseGradient(css).stops.flatMap(s => (s.kind === 'stop' ? [s.color] : []))

describe('import: every pasted color arrives', () => {
  it('color-mix() and relative colors become the color they compute to', () => {
    expect(colors('linear-gradient(red, color-mix(in oklab, red, blue) 20%, blue)')).toEqual(['red', 'oklab(0.539985 0.0962 -0.0928)', 'blue'])
    expect(colors('linear-gradient(red, oklch(from red l c calc(h + 90)), blue)')).toHaveLength(3)
  })

  it('a leading color-mix() is a stop, and its `in` is not the gradient color space', () => {
    const g = parseGradient('linear-gradient(color-mix(in oklab, red, blue) 10%, lime)')
    expect(g.space).toBeUndefined()
    expect(g.stops[0]).toMatchObject({ kind: 'stop', position1: '10%' })
    load('linear-gradient(color-mix(in oklab, red, blue) 10%, lime)')
    expect(get(gradient_space)).toBe('oklab')
  })

  it.each([
    ['linear-gradient(to right, var(--brand), red, blue)', 'var(--brand)'],
    ['linear-gradient(var(--brand) 10%, red, blue)', 'var(--brand) 10%'],
    ['linear-gradient(red, currentColor, blue)', 'currentColor'],
    ['linear-gradient(to right, var(--tw-gradient-stops))', 'var(--tw-gradient-stops)'],
    ['linear-gradient(red, blu, lime)', 'blu'],
  ])('%s names the stop it cannot read instead of dropping it', (css, name) => {
    expect(() => parseMultipleGradients(css)).toThrow(ParseError)
    expect(() => parseMultipleGradients(css)).toThrow(`"${name}"`)
  })

  it('a layer it cannot read is reported, not skipped', () => {
    expect(() => parseMultipleGradients('linear-gradient(red, blue), linear-gradient(var(--a), red)')).toThrow('var(--a)')
  })

  it.each([
    'linear-gradient(red, 20px, blue)',
    'linear-gradient(red, calc(50% - 1em), blue)',
    'linear-gradient(calc(45deg), red, blue)',
    'radial-gradient(calc(50px) circle, red, blue)',
    'linear-gradient(red calc(10% + 1px), blue 20px)',
  ])('%s still imports, with what the controls cannot hold left automatic', css => {
    expect(parseGradient(css).stops.map(s => s.kind)).toEqual(['stop', 'stop'])
  })

  it('ignores CSS comments', () => {
    expect(colors('linear-gradient(/* from, to */ red, /* mid */ lime 20%, blue)')).toEqual(['red', 'lime', 'blue'])
  })
})

describe('import: angles and hints', () => {
  it('gradians are not radians', () => {
    load('linear-gradient(50grad, red, blue)')
    expect(Number(get(linear_angle))).toBe(45)
    load('conic-gradient(from 100grad, red, blue)')
    expect(Number(get(conic_angle))).toBe(90)
    load('conic-gradient(from 1rad, red, blue)')
    expect(Number(get(conic_angle))).toBeCloseTo(57.2958)
  })

  // positions measured against Chromium, Firefox and WebKit
  it.each([
    ['linear-gradient(red, 20%, blue, lime)', [0, 20, 60, 80, 100]],
    ['linear-gradient(red, blue, 90%, lime)', [0, 22.5, 45, 90, 100]],
    ['linear-gradient(red, 40%, blue, lime, red)', [0, 40, 60, 70, 80, 90, 100]],
    ['linear-gradient(red, 20%, blue, 70%, lime)', [0, 20, 45, 70, 100]],
    ['linear-gradient(red 50%, 20%, blue, lime)', [50, 20, 75, 87.5, 100]],
  ])('%s keeps the hint and places the other stops around it', (css, positions) => {
    load(css)
    const stops = get(gradient_stops) as any[]
    expect(stops.map(s => s.kind)).toEqual(positions.map((_, i) => (i % 2 ? 'hint' : 'stop')))
    expect(stops.map(s => Number(s.position1 ?? s.percentage))).toEqual(positions)
  })

  it('leaves stops automatic when there are no hints', () => {
    load('linear-gradient(red, blue, lime)')
    expect(get(gradient_stops).every((s: any) => Number(s.auto) === Number(s.position1 ?? s.percentage))).toBe(true)
  })
})
