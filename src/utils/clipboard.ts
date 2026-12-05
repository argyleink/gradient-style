// Firefox and Safari only let navigator.clipboard.writeText() run during transient user
// activation (~5s after a click or key press). The action menus are native <select>s whose
// command runs on `change`, so a user who opens "Global Actions" or a stop's menu and takes a
// moment to pick "Copy modern CSS" / "Copy CSS color" is past that window: the write is
// refused with NotAllowedError. Chromium lets a focused page write without activation, which
// is why the copy only "didn't work" in Firefox, and it failed silently as an unhandled
// rejection. Every copy now says what happened: a "Copied" status on success, or a dialog
// with the text selected and ready for Ctrl/Cmd+C when the browser says no.

const TOAST_MS = 1600

let toast: HTMLElement | undefined
let toastTimer: ReturnType<typeof setTimeout> | undefined

function announce(message: string) {
  if (!toast || !toast.isConnected) {
    toast = document.createElement('div')
    toast.className = 'copy-toast'
    toast.setAttribute('role', 'status')
    toast.setAttribute('popover', 'manual')
    toast.style.cssText = [
      'inset: auto auto var(--size-5, 1.5rem) 50%',
      'translate: -50% 0',
      'margin: 0',
      'padding: var(--size-2, .5rem) var(--size-3, 1rem)',
      'border: none',
      'border-radius: var(--radius-round, 1e5px)',
      'background: var(--gray-0, #f8f9fa)',
      'color: var(--gray-9, #212529)',
      'font-size: var(--font-size-1, 1rem)',
      'box-shadow: var(--shadow-3, 0 2px 8px #0004)',
    ].join(';')
    document.body.append(toast)
  }
  toast.textContent = message
  showPopover(toast)
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => hidePopover(toast!), TOAST_MS)
}

function showPopover(el: HTMLElement) {
  if (typeof el.showPopover !== 'function') { el.hidden = false; return }
  if (!el.matches(':popover-open')) el.showPopover()
}

function hidePopover(el: HTMLElement) {
  if (typeof el.hidePopover !== 'function') { el.hidden = true; return }
  if (el.matches(':popover-open')) el.hidePopover()
}

// The one path that never needs a permission: the user's own copy shortcut on selected text.
let openFallback: HTMLDialogElement | undefined

function offerManualCopy(text: string) {
  // One dialog at a time: a second blocked copy replaces the first instead of stacking modals.
  openFallback?.close()
  const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
  const dialog = document.createElement('dialog')
  dialog.className = 'copy-fallback'
  dialog.setAttribute('aria-labelledby', 'copy-fallback-title')
  dialog.style.cssText = 'max-inline-size: min(60ch, 90vw); padding: var(--size-4, 1rem); border-radius: var(--radius-3, .5rem)'

  const title = document.createElement('h2')
  title.id = 'copy-fallback-title'
  title.textContent = "Your browser blocked the copy"
  title.style.cssText = 'font-size: var(--font-size-3, 1.25rem); margin-block-end: var(--size-2, .5rem)'

  const hint = document.createElement('p')
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  hint.textContent = touch
    ? "It's selected below, tap and hold it, then choose Copy."
    : `It's selected below, press ${mac ? '⌘C' : 'Ctrl+C'} to copy it.`

  const field = document.createElement('textarea')
  field.readOnly = true
  field.value = text
  field.rows = Math.min(14, text.split('\n').length + 1)
  field.setAttribute('aria-label', 'Text to copy')
  field.style.cssText = 'inline-size: 100%; margin-block: var(--size-2, .5rem); font-family: var(--font-mono, monospace); font-size: var(--font-size-0, .875rem)'

  const form = document.createElement('form')
  form.method = 'dialog'
  const close = document.createElement('button')
  close.textContent = 'Close'
  form.append(close)

  dialog.append(title, hint, field, form)
  document.body.append(dialog)

  // Close after the browser's own copy has read the selection: hiding the field inside the
  // `copy` event would leave nothing selected to copy.
  field.addEventListener('copy', () => {
    setTimeout(() => {
      dialog.close()
      announce('Copied')
    })
  }, { once: true })
  dialog.addEventListener('close', () => {
    dialog.remove()
    if (openFallback === dialog) openFallback = undefined
    // The trigger is often a native <select> that re-rendered; only refocus it if it's still there.
    if (returnFocus?.isConnected) returnFocus.focus()
  }, { once: true })
  openFallback = dialog

  dialog.showModal()
  field.focus()
  field.select()
}

/** Copies `text`, tells the user how it went, and resolves `true` only if the write landed. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
  } catch (error) {
    // NotAllowedError (no user activation / permission), or no async clipboard at all
    console.warn('Clipboard write failed, offering manual copy:', error)
    offerManualCopy(text)
    return false
  }
  announce('Copied')
  return true
}
