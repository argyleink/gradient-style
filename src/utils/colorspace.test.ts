import { describe, it, expect } from 'vitest'
import { sdrSpaceNotice } from './colorspace'

describe('sdrSpaceNotice (#47)', () => {
  it('stays quiet while the HDR preview is on', () => {
    expect(sdrSpaceNotice(true, true, 'display-p3')).toBe('')
    expect(sdrSpaceNotice(true, false, 'oklch')).toBe('')
  })

  it('stays quiet until the space is changed with HDR off', () => {
    expect(sdrSpaceNotice(false, false, 'oklab')).toBe('')
  })

  it('warns, naming the space, when a space is picked with HDR off', () => {
    const msg = sdrSpaceNotice(false, true, 'rec2020')
    expect(msg).toContain('HDR is off')
    expect(msg).toContain('sRGB fallback')
    expect(msg).toMatch(/rec2020\.$/)
  })

  it('skips srgb, which the classic gradient already matches', () => {
    expect(sdrSpaceNotice(false, true, 'srgb')).toBe('')
  })
})
