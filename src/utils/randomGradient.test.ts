import { describe, it, expect } from 'vitest'
import Color from 'colorjs.io'
import { randomGradient } from './randomGradient'
import { parseGradient } from '../lib/parseGradient'

// small deterministic PRNG so every run checks the same 300 gradients
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const samples = Array.from({ length: 300 }, (_, i) => randomGradient(mulberry32(i + 1), `layer-${i}`))
const colorsOf = (l: any) => l.stops.filter((s: any) => s.kind === 'stop').map((s: any) => s.color)

describe('randomGradient (#52)', () => {
  it('is deterministic for a given rng', () => {
    const a = randomGradient(mulberry32(42), 'x')
    const b = randomGradient(mulberry32(42), 'x')
    expect(a).toEqual(b)
  })

  it('rolls every gradient type', () => {
    const types = new Set(samples.map(l => l.type))
    expect([...types].sort()).toEqual(['conic', 'linear', 'radial'])
  })

  it('makes 2-5 valid colors with hints between them and auto positions filled in', () => {
    for (const l of samples) {
      const kinds = l.stops.map((s: any) => s.kind)
      const colors = colorsOf(l)
      expect(colors.length).toBeGreaterThanOrEqual(2)
      expect(colors.length).toBeLessThanOrEqual(5)
      kinds.forEach((k: string, i: number) => expect(k).toBe(i % 2 === 0 ? 'stop' : 'hint'))
      for (const c of colors) expect(() => new Color(c)).not.toThrow()
      const first = l.stops[0] as any
      const last = l.stops[l.stops.length - 1] as any
      expect(Number(first.auto)).toBe(0)
      expect(Number(last.auto)).toBe(100)
    }
  })

  it('keeps neighboring colors apart in lightness so the blend never muds out', () => {
    for (const l of samples) {
      const colors = colorsOf(l)
      for (let i = 1; i < colors.length; i++) {
        const a = new Color(colors[i - 1]).to('oklch').coords[0]
        const b = new Color(colors[i]).to('oklch').coords[0]
        if (colors[i] === colors[0] && i === colors.length - 1 && l.type === 'conic') continue
        expect(Math.abs(a - b)).toBeGreaterThanOrEqual(0.1)
      }
    }
  })

  it('only uses longer hue interpolation in cylindrical spaces', () => {
    for (const l of samples) {
      if (l.interpolation === 'longer') expect(['oklch', 'lch']).toContain(l.space)
    }
  })

  it('builds modern + classic CSS that the import parser reads back as the same gradient', () => {
    for (const l of samples) {
      const { modern, classic } = l.cachedCss!
      expect(modern.startsWith(`${l.type}-gradient(`)).toBe(true)
      expect(classic).not.toMatch(/oklch|\bin\s/)
      const parsed = parseGradient(modern)
      expect(parsed.type).toBe(l.type)
      expect(parsed.stops.filter((s: any) => s.kind !== 'hint').length).toBe(colorsOf(l).length)
    }
  })
})
