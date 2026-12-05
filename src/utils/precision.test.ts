import { describe, it, expect } from 'vitest'
import { isFine, snapPercent, nudgePercent, startPercent, FINE_DRAG_SCALE, keepFocusAfterMerge } from './precision'

describe('fine stop/hint positions (#84)', () => {
  it('Alt/Option is the fine modifier', () => {
    expect(isFine({ altKey: true })).toBe(true)
    expect(isFine({ altKey: false })).toBe(false)
    expect(isFine(null)).toBe(false)
  })

  it('snaps to whole percents normally and to tenths in fine mode', () => {
    expect(snapPercent(33.46)).toBe(33)
    expect(snapPercent(33.46, true)).toBe(33.5)
    expect(snapPercent(0.1 + 0.2, true)).toBe(0.3)
    expect(String(snapPercent(29.999999999, true))).toBe('30')
  })

  it('nudges by 1 (keeping decimals) or 0.1 without float noise', () => {
    expect(nudgePercent(16.5, 1)).toBe(17.5)
    expect(nudgePercent(16.5, -1)).toBe(15.5)
    expect(nudgePercent(20, 1, true)).toBe(20.1)
    let v = 0
    for (let i = 0; i < 3; i++) v = nudgePercent(v, 1, true)
    expect(String(v)).toBe('0.3')
    expect(nudgePercent('42', -1, true)).toBe(41.9)
    expect(nudgePercent(null, 1)).toBe(1)
    expect(nudgePercent(33.333, 1)).toBe(34.333)
    expect(nudgePercent(16.55, 1, true)).toBe(16.65)
    expect(nudgePercent('10px', 1)).toBe('10px')
  })

  it('starts a drag from the exact position, not a truncated one', () => {
    expect(startPercent(16.5)).toBe(16.5)
    expect(startPercent('33.3')).toBe(33.3)
    expect(startPercent(null)).toBe(0)
  })

  it('slows fine drags 10x', () => {
    expect(FINE_DRAG_SCALE).toBe(0.1)
  })

  it('hands focus to the surviving handle when a nudge merges a span', () => {
    document.body.innerHTML = '<div id="p1" tabindex="0"></div><div id="p2" tabindex="0"></div>'
    const p1 = document.getElementById('p1')!, p2 = document.getElementById('p2')!
    p2.focus()
    expect(keepFocusAfterMerge(p2, p1)).toBe(false) // still mounted: leave focus alone
    p2.remove()
    expect(document.activeElement).toBe(document.body)
    expect(keepFocusAfterMerge(p2, p1)).toBe(true)
    expect(document.activeElement).toBe(p1)
  })

  it('does not steal focus the user already moved elsewhere', () => {
    document.body.innerHTML = '<div id="p1" tabindex="0"></div><div id="p2" tabindex="0"></div><input id="other">'
    const p1 = document.getElementById('p1')!, p2 = document.getElementById('p2')!
    p2.remove()
    ;(document.getElementById('other') as HTMLInputElement).focus()
    expect(keepFocusAfterMerge(p2, p1)).toBe(false)
    expect(keepFocusAfterMerge(p2, null)).toBe(false)
  })
})
