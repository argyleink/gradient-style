import { describe, it, expect, vi, afterEach } from 'vitest'
import { focusNewestStopColor } from './focusStop'

function mount(colors: string[]) {
  document.body.innerHTML = `
    <section class="gradient-stops">
      ${colors.map(c => `<fieldset class="stop"><input type="text" class="color-string" value="${c}"></fieldset>`).join('<fieldset class="hint"><input type="number"></fieldset>')}
    </section>
    <button class="add-color">Add a random color</button>`
  return [...document.querySelectorAll<HTMLInputElement>('.color-string')]
}

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })

describe('focusNewestStopColor (#51)', () => {
  it('focuses the last color stop field, not the add button', () => {
    const inputs = mount(['red', 'blue', 'oklch(80% 0.3 120)'])
    ;(document.querySelector('.add-color') as HTMLButtonElement).focus()
    const result = focusNewestStopColor()
    expect(result).toBe(inputs[2])
    expect(document.activeElement).toBe(inputs[2])
  })

  it('selects the whole color so a paste or typed value replaces it', () => {
    const inputs = mount(['red', 'oklch(80% 0.3 120)'])
    focusNewestStopColor()
    expect(inputs[1].selectionStart).toBe(0)
    expect(inputs[1].selectionEnd).toBe('oklch(80% 0.3 120)'.length)
  })

  it('scrolls the field into view, instantly under reduced motion', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }))
    const inputs = mount(['red', 'blue'])
    const spy = vi.fn()
    inputs[1].scrollIntoView = spy
    focusNewestStopColor()
    expect(spy).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'auto' })
  })

  it('scrolls smoothly when motion is allowed', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    const inputs = mount(['red', 'blue'])
    const spy = vi.fn()
    inputs[1].scrollIntoView = spy
    focusNewestStopColor()
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }))
  })

  it('ignores hint inputs and returns null when there are no stops', () => {
    document.body.innerHTML = '<fieldset class="hint"><input class="color-string"></fieldset>'
    expect(focusNewestStopColor()).toBeNull()
  })
})
