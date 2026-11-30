import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { actionMenu } from './actionMenu'

// Mirrors the Global / Color Stop / Layer Actions markup: a command select over a button.
// A closed native select commits on ArrowDown and type-ahead (Firefox), so these keys
// must open the picker instead of running "Start new" / "Move up" behind the user's back.
function mount() {
  document.body.innerHTML = `
    <button class="global-actions">
      <select tabindex="-1">
        <option disabled selected>Global Actions</option>
        <option>Start new</option>
        <option>Copy modern CSS</option>
      </select>
    </button>`
  const select = document.querySelector('select') as HTMLSelectElement
  const button = document.querySelector('button') as HTMLButtonElement
  const showPicker = vi.fn()
  select.showPicker = showPicker
  const action = actionMenu(select)
  return { select, button, showPicker, action }
}

const key = (el: Element, k: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init })
  el.dispatchEvent(e)
  return e
}

describe('actionMenu', () => {
  let m: ReturnType<typeof mount>
  beforeEach(() => { m = mount() })
  afterEach(() => { m.action.destroy(); document.body.innerHTML = '' })

  it.each(['ArrowDown', 'ArrowUp', 'ArrowRight', 'Home', 'End', 'PageDown', 's', 'C'])(
    '%s on the closed select opens the menu instead of committing an option',
    (k) => {
      const e = key(m.select, k)
      expect(e.defaultPrevented).toBe(true)
      expect(m.showPicker).toHaveBeenCalledTimes(1)
    })

  it.each([['Tab', {}], ['Escape', {}], [' ', {}], ['Enter', {}], ['c', { ctrlKey: true }], ['f', { altKey: true }], ['Shift', {}]])(
    'leaves %s alone', (k, init) => {
      const e = key(m.select, k as string, init as KeyboardEventInit)
      expect(e.defaultPrevented).toBe(false)
      expect(m.showPicker).not.toHaveBeenCalled()
    })

  it('ignores keys from an open base-select picker (focus is on an option)', () => {
    const e = key(m.select.options[1], 'ArrowDown')
    expect(e.defaultPrevented).toBe(false)
    expect(m.showPicker).not.toHaveBeenCalled()
  })

  it('keyboard activation of the button opens the menu', () => {
    m.button.click() // Enter/Space on a focused button dispatches a click targeted at it
    expect(m.showPicker).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(m.select)
  })

  it('a click that lands on the select is left to the browser', () => {
    m.select.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(m.showPicker).not.toHaveBeenCalled()
  })

  it('a picker that cannot open (no user activation) does not throw', () => {
    m.showPicker.mockImplementation(() => { throw new DOMException('no activation', 'NotAllowedError') })
    expect(() => key(m.select, 'ArrowDown')).not.toThrow()
  })

  it('destroy removes the listeners', () => {
    m.action.destroy()
    expect(key(m.select, 'ArrowDown').defaultPrevented).toBe(false)
    m.button.click()
    expect(m.showPicker).not.toHaveBeenCalled()
  })
})
