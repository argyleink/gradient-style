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

describe('actionMenu focus after a command', () => {
  // two rows, like the layer / stop lists; a command can drop or move the focused row
  let actions: { destroy(): void }[] = []
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.innerHTML = [0, 1].map(i => `
      <div class="row"><button class="layer-actions"><select tabindex="-1">
        <option disabled selected>Layer Actions</option><option>Remove</option>
      </select></button></div>`).join('')
    actions = [...document.querySelectorAll('select')].map(s => actionMenu(s))
  })
  afterEach(() => { actions.forEach(a => a.destroy()); vi.useRealTimers(); document.body.innerHTML = '' })

  const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('button.layer-actions')]
  const pick = (via: 'key' | 'pointer', row: number, command: () => void) => {
    const select = buttons()[row].querySelector('select')!
    select.focus()
    document.dispatchEvent(via === 'key' ? new KeyboardEvent('keydown', { key: 'Enter' }) : new Event('pointerdown'))
    command()
    select.dispatchEvent(new Event('change', { bubbles: true }))
  }

  it('keyboard Remove: focus lands on the row now in that position, not <body>', () => {
    const next = buttons()[1]
    pick('key', 0, () => {})
    document.querySelector('.row')!.remove() // the store update re-renders the list
    vi.advanceTimersByTime(200)
    expect(document.activeElement).toBe(next)
  })

  it('keyboard Remove of the last row: focus goes to the new last row', () => {
    const first = buttons()[0]
    pick('key', 1, () => {})
    document.querySelectorAll('.row')[1].remove()
    vi.advanceTimersByTime(200)
    expect(document.activeElement).toBe(first)
  })

  it('keyboard Move down: the moved row keeps focus', () => {
    const [moved] = buttons()
    pick('key', 0, () => {})
    document.body.append(moved.parentElement!) // keyed move blurs the select
    vi.advanceTimersByTime(200)
    expect(document.activeElement).toBe(moved)
  })

  it('a row that outros late is still caught', () => {
    const next = buttons()[1]
    pick('key', 0, () => {})
    vi.advanceTimersByTime(800)
    document.querySelector('.row')!.remove()
    vi.advanceTimersByTime(200)
    expect(document.activeElement).toBe(next)
  })

  it('mouse picks are left alone (no focus jump, no tooltip)', () => {
    pick('pointer', 0, () => {})
    document.querySelector('.row')!.remove()
    vi.advanceTimersByTime(2000)
    expect(document.activeElement).toBe(document.body)
  })

  it('a command that moves focus itself (a dialog) keeps it', () => {
    const input = document.body.appendChild(document.createElement('input'))
    pick('key', 0, () => input.focus())
    vi.advanceTimersByTime(2000)
    expect(document.activeElement).toBe(input)
  })

  it('gives up after the settle window', () => {
    pick('key', 0, () => {})
    vi.advanceTimersByTime(2000)
    document.querySelector('.row')!.remove()
    vi.advanceTimersByTime(500)
    expect(document.activeElement).toBe(document.body)
  })
})
