import { describe, expect, it } from 'vitest'
import { centerValueText, handleAria, handleLabel, nudgeCenter, stopColorLabel, stopOrdinal } from './handleA11y'

const stops = [
  { kind: 'stop', color: 'oklch(70% 0.5 340)', position1: 0, position2: 0 },
  { kind: 'hint', percentage: 30, auto: 50 },
  { kind: 'stop', color: 'red', position1: 40, position2: 60 },
  { kind: 'hint', percentage: null, auto: 80 },
  { kind: 'stop', color: 'blue', position1: '20px', position2: '20px' },
]

describe('stop handle names', () => {
  it('counts color stops only', () => {
    expect([0, 1, 2, 3, 4].map(i => stopOrdinal(stops, i))).toEqual([1, 1, 2, 2, 3])
  })

  it('names single stops, span ends and hints', () => {
    expect(handleLabel(stops, 0, 'position1')).toBe('Stop 1, oklch(70% 0.5 340)')
    expect(handleLabel(stops, 2, 'position1')).toBe('Stop 2 start, red')
    expect(handleLabel(stops, 2, 'position2')).toBe('Stop 2 end, red')
    expect(handleLabel(stops, 1, 'percentage')).toBe('Transition hint between stops 1 and 2')
    expect(handleLabel(stops, 3, 'percentage')).toBe('Transition hint between stops 2 and 3')
    expect(stopColorLabel(stops, 2)).toBe('Edit stop 2 color, red')
  })
})

describe('stop handle values', () => {
  it('is a 0..100 slider with a percent valuetext', () => {
    expect(handleAria(stops, 2, 'position2')).toEqual({
      'aria-label': 'Stop 2 end, red',
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      'aria-valuenow': 60,
      'aria-valuetext': '60%',
    })
  })

  it('falls back to the auto midpoint for an unset hint', () => {
    const a = handleAria(stops, 3, 'percentage')
    expect(a['aria-valuenow']).toBe(80)
    expect(a['aria-valuetext']).toBe('80%')
  })

  it('reads conic positions as degrees too', () => {
    expect(handleAria(stops, 1, 'percentage', { conic: true })['aria-valuetext']).toBe('30%, 108 degrees')
  })

  it('keeps non-percent lengths as text without a fake number', () => {
    const a = handleAria(stops, 4, 'position1')
    expect(a['aria-valuenow']).toBeUndefined()
    expect(a['aria-valuetext']).toBe('20px')
  })
})

describe('center keyboard', () => {
  it('moves 1% per arrow, y grows downward', () => {
    expect(nudgeCenter('ArrowRight', { x: 50, y: 50 })).toEqual({ x: 51, y: 50 })
    expect(nudgeCenter('ArrowUp', { x: 50, y: 50 })).toEqual({ x: 50, y: 49 })
    expect(nudgeCenter('ArrowDown', { x: 50, y: 50 })).toEqual({ x: 50, y: 51 })
  })

  it('Alt is 0.1%, Shift is 10%, clamped to the sliders range', () => {
    expect(nudgeCenter('ArrowLeft', { x: 50, y: 50 }, { fine: true })).toEqual({ x: 49.9, y: 50 })
    expect(nudgeCenter('ArrowLeft', { x: -95, y: 0 }, { coarse: true })).toEqual({ x: -100, y: 0 })
    expect(nudgeCenter('ArrowDown', { x: 0, y: 195 }, { coarse: true })).toEqual({ x: 0, y: 200 })
  })

  it('ignores other keys', () => {
    expect(nudgeCenter('Enter', { x: 50, y: 50 })).toBeNull()
  })

  it('describes the center by name or by percentages', () => {
    expect(centerValueText('top left', 0, 0)).toBe('top left')
    expect(centerValueText('--', 30, 40.5)).toBe('30% across, 40.5% down')
  })
})
