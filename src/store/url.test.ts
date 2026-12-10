import { describe, it, expect } from 'vitest'
import { serializeUrl, deserializeUrl, explicitPosition, parseUrlAngle } from './url'

describe('share URL restore helpers', () => {
  it('treats an all-null position as "use the named keyword"', () => {
    expect(explicitPosition({ x: null, y: null })).toBe(null)
    expect(explicitPosition({})).toBe(null)
    expect(explicitPosition(null)).toBe(null)
    expect(explicitPosition({ x: '', y: undefined })).toBe(null)
  })

  it('keeps real coordinates, including 0 and decimals', () => {
    expect(explicitPosition({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 })
    expect(explicitPosition({ x: 12.5, y: '40' })).toEqual({ x: 12.5, y: 40 })
    expect(explicitPosition({ x: 30, y: null })).toEqual({ x: 30, y: null })
  })

  it('keeps fractional linear angles', () => {
    expect(parseUrlAngle('22.5')).toBe(22.5)
    expect(parseUrlAngle('57.2958')).toBe(57.2958)
    expect(parseUrlAngle('0')).toBe(0)
    expect(parseUrlAngle(null)).toBe(null)
    expect(parseUrlAngle('')).toBe(null)
    expect(parseUrlAngle('nope')).toBe(null)
  })

  it('a named conic position survives a serialize/deserialize round trip', () => {
    const hash = serializeUrl({
      type: 'conic',
      space: 'oklch',
      conic_angle: '0',
      conic_position: { x: null, y: null },
      conic_named_position: 'top left',
      stops: [{ kind: 'stop', color: 'red', auto: 0, position1: 0, position2: 0 }],
    })
    const restored: any = deserializeUrl('#' + hash)
    expect(explicitPosition(restored.conic_position)).toBe(null)
    expect(restored.conic_named_position).toBe('top left')
  })

  it('an explicit radial position still wins over the keyword', () => {
    const restored: any = deserializeUrl('#' + serializeUrl({
      type: 'radial',
      radial_position: { x: 30, y: 70 },
      radial_named_position: '--',
    }))
    expect(explicitPosition(restored.radial_position)).toEqual({ x: 30, y: 70 })
  })

  it('a fractional linear angle survives the round trip', () => {
    const restored: any = deserializeUrl('#' + serializeUrl({ type: 'linear', linear_named_angle: '--', linear_angle: '22.5' }))
    expect(parseUrlAngle(restored.linear_angle)).toBe(22.5)
  })
})
