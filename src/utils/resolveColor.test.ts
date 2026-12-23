import { describe, it, expect, afterEach, vi } from 'vitest'
import { resolveColor } from './resolveColor'

describe('resolveColor', () => {
  afterEach(() => vi.restoreAllMocks())

  it('returns the computed color and cleans up its probe', () => {
    const before = document.body.childElementCount
    expect(resolveColor('rgb(255, 0, 0)')).toBe('rgb(255, 0, 0)')
    expect(document.body.childElementCount).toBe(before)
  })

  it('refuses invalid colors and values that belong to the page', () => {
    expect(resolveColor('nope')).toBeNull()
    expect(resolveColor('var(--surface-1)')).toBeNull()
    expect(resolveColor('color-mix(in srgb, var(--brand), red)')).toBeNull()
  })

  it('refuses a color that changes with the page around it', () => {
    let n = 0
    vi.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ color: `rgb(${n++}, 0, 0)` }) as any)
    expect(resolveColor('red')).toBeNull()
  })
})
