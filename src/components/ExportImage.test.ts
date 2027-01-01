import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent, screen, waitFor } from '@testing-library/svelte'

const exported = vi.hoisted(() => ({ calls: [] as any[], wideSupported: true, fail: false }))
vi.mock('../utils/exportImage', async (original) => {
  const real = await original<typeof import('../utils/exportImage')>()
  return {
    ...real,
    canSaveWide: async () => exported.wideSupported,
    exportImage: async (options: any) => {
      exported.calls.push(options)
      if (exported.fail) throw new Error('too big')
      return { blob: new Blob(['png']), ...real.outputPixels(options), wide: options.wide }
    },
  }
})

import ExportImage from './ExportImage.svelte'

// jsdom has no dialog methods, object URLs or matchMedia
let p3Screen = false
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false; this.dispatchEvent(new Event('close')) }
  URL.createObjectURL ??= () => 'blob:test'
  URL.revokeObjectURL ??= () => {}
  window.matchMedia = ((query: string) => ({ matches: query.includes('p3') && p3Screen })) as any
})

const props = { background: 'MODERN', fallback: 'CLASSIC', grain: 7, hdr: true, boxWidth: 640, boxHeight: 360 }
const last = () => exported.calls.at(-1)
const status = () => screen.getByRole('status', { hidden: true }).textContent
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Save as image' }))

beforeEach(() => { Object.assign(exported, { calls: [], wideSupported: true, fail: false }); p3Screen = false })
afterEach(() => cleanup())

describe('save as image', () => {
  it('does no work until it is opened, then makes the preview-sized file', async () => {
    render(ExportImage, props)
    expect(exported.calls).toHaveLength(0)
    await open()
    await waitFor(() => expect(status()).toContain('640 × 360 PNG, sRGB'))
    expect(last()).toMatchObject({ background: 'MODERN', fallback: 'CLASSIC', grain: 7, wide: false })
  })

  it('follows the color gamut of the screen until a color is picked', async () => {
    p3Screen = true
    render(ExportImage, props)
    await open()
    await waitFor(() => expect(status()).toContain('Display P3'))
    await fireEvent.change(screen.getByLabelText('Color'), { target: { value: 'srgb' } })
    await waitFor(() => expect(status()).toContain('sRGB'))
  })

  it('offers no P3 choice where the browser cannot write it', async () => {
    p3Screen = true
    exported.wideSupported = false
    render(ExportImage, props)
    await open()
    await waitFor(() => expect(status()).toContain('sRGB'))
    expect(screen.queryByLabelText('Color')).toBeNull()
  })

  it('saves the classic gradient when HDR is off', async () => {
    p3Screen = true
    render(ExportImage, { ...props, hdr: false })
    await open()
    await waitFor(() => expect(status()).toContain('sRGB'))
    expect(last()).toMatchObject({ background: 'CLASSIC', wide: false })
  })

  it('downloads the file it shows, named by size, and closes', async () => {
    const names: string[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download) })
    render(ExportImage, props)
    await open()
    await fireEvent.change(screen.getByLabelText('Size'), { target: { value: screen.getByText(/^4K/).getAttribute('value') ?? '1' } })
    await waitFor(() => expect(status()).toContain('3840 × 2160 PNG'))
    await fireEvent.click(screen.getByText('Save PNG'))
    expect(names).toEqual(['gradient-3840x2160.png'])
    expect(document.querySelector('dialog')!.open).toBe(false)
    click.mockRestore()
  })

  it('will not save an old picture when a custom side is empty, or a failed one', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(ExportImage, props)
    await open()
    await waitFor(() => expect(status()).toContain('PNG'))
    const size = screen.getByLabelText('Size') as HTMLSelectElement
    size.value = 'custom'
    await fireEvent.change(size)
    await fireEvent.input(screen.getByLabelText('Width'), { target: { value: '' } })
    await waitFor(() => expect(status()).toContain('Enter a width and height'))
    await fireEvent.submit(document.querySelector('form')!)

    exported.fail = true
    await fireEvent.input(screen.getByLabelText('Width'), { target: { value: '500' } })
    await waitFor(() => expect(status()).toContain("couldn't make this image"))
    await fireEvent.submit(document.querySelector('form')!)
    expect(click).not.toHaveBeenCalled()
    click.mockRestore()
  })

  it('puts an out-of-range side right instead of letting validation block the save', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(ExportImage, props)
    await open()
    await fireEvent.change(screen.getByLabelText('Size'), { target: { value: 'custom' } })
    const width = screen.getByLabelText('Width') as HTMLInputElement
    await fireEvent.input(width, { target: { value: '5000' } })
    await fireEvent.change(width)
    await waitFor(() => expect(status()).toContain('4096 × 900 PNG'))
    expect(width.value).toBe('4096')
    // a real click runs the browser's validation, which fireEvent.submit would skip
    await fireEvent.click(screen.getByText('Save PNG'))
    expect(click).toHaveBeenCalledOnce()
    click.mockRestore()
  })
})
