import { describe, it, expect, vi, beforeEach } from 'vitest'
import { copyToClipboard } from './clipboard'

function stubClipboard(writeText: (t: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
}

beforeEach(() => {
  document.body.innerHTML = ''
  const proto = HTMLDialogElement.prototype as any
  proto.showModal ??= function () { this.setAttribute('open', '') }
  proto.close ??= function () { this.removeAttribute('open'); this.dispatchEvent(new Event('close')) }
})

describe('copyToClipboard', () => {
  it('writes the text and announces success', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    stubClipboard(writeText)
    await expect(copyToClipboard('a { color: red }')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('a { color: red }')
    const status = document.querySelector('[role="status"]')
    expect(status?.textContent).toBe('Copied')
    expect(document.querySelector('dialog')).toBeNull()
  })

  it('never rejects when the browser blocks the write (Firefox without user activation)', async () => {
    stubClipboard(() => Promise.reject(new DOMException('Clipboard write was blocked due to lack of user activation.', 'NotAllowedError')))
    await expect(copyToClipboard('--hdr-gradient: x')).resolves.toBe(false)
    const dialog = document.querySelector('dialog.copy-fallback') as HTMLDialogElement
    expect(dialog).not.toBeNull()
    expect(dialog.hasAttribute('open')).toBe(true)
    const field = dialog.querySelector('textarea')!
    expect(field.value).toBe('--hdr-gradient: x')
    expect(document.activeElement).toBe(field)
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length])
  })

  it('falls back when there is no async clipboard at all', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    await expect(copyToClipboard('x')).resolves.toBe(false)
    expect(document.querySelector('dialog.copy-fallback textarea')).not.toBeNull()
  })

  it('closes the fallback and confirms once the user copies the selection', async () => {
    stubClipboard(() => Promise.reject(new DOMException('no', 'NotAllowedError')))
    await copyToClipboard('y')
    const field = document.querySelector('dialog.copy-fallback textarea')!
    field.dispatchEvent(new Event('copy', { bubbles: true }))
    expect(document.querySelector('dialog.copy-fallback')).not.toBeNull()
    await new Promise(r => setTimeout(r))
    expect(document.querySelector('dialog.copy-fallback')).toBeNull()
    expect(document.querySelector('[role="status"]')?.textContent).toBe('Copied')
  })

  it('keeps one fallback dialog and hands focus back to the trigger on close', async () => {
    stubClipboard(() => Promise.reject(new DOMException('no', 'NotAllowedError')))
    const trigger = document.createElement('button')
    document.body.append(trigger)
    trigger.focus()
    await copyToClipboard('first')
    await copyToClipboard('second')
    const dialogs = document.querySelectorAll('dialog.copy-fallback')
    expect(dialogs).toHaveLength(1)
    expect((dialogs[0].querySelector('textarea') as HTMLTextAreaElement).value).toBe('second')
    ;(dialogs[0] as HTMLDialogElement).close()
    expect(document.activeElement).toBe(trigger)
  })
})
