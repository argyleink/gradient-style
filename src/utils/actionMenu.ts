// The Global / Color Stop / Layer action menus are a <select tabindex="-1"> laid over a
// <button>: every option is a command that runs on `change`, then the select resets to
// its disabled heading. Two things break that outside Chromium's base-select picker:
//
// 1. A closed native select commits on arrow keys and type-ahead letters (Firefox, and
//    Chromium on Windows). After a mouse user opens a menu and dismisses it, focus stays
//    on the select, so a stray ArrowDown silently runs the first command: "Start new"
//    wipes the gradient, "Move up" reorders a layer.
// 2. The select can't be tabbed to and Enter/Space on the button did nothing, so the
//    menus were unreachable from the keyboard.
//
// Keys that would commit on the closed select open the picker instead, and activating
// the button (keyboard, or a click that lands on it rather than the select) opens it too.

const COMMIT_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Home', 'End', 'PageUp', 'PageDown',
])

export function commitsOnClosedSelect(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey) return false
  if (COMMIT_KEYS.has(e.key)) return true
  if (e.altKey) return false // Alt+letter is an accelerator, not type-ahead
  // type-ahead: a single printable character (Space is the browser's own "open" key)
  return e.key.length === 1 && e.key !== ' '
}

function openPicker(select: HTMLSelectElement) {
  select.focus()
  try {
    select.showPicker()
  } catch {
    // no showPicker (older engines) or no user activation: leave the menu closed
  }
}

// Last input modality, so focus is only put back for keyboard users: a programmatic
// focus after a mouse pick would pop the button's tooltip for no reason.
let lastInput: 'key' | 'pointer' = 'pointer'
const onAnyKey = () => { lastInput = 'key' }
const onAnyPointer = () => { lastInput = 'pointer' }
let users = 0

// Re-check while rows move and outro (the stop list's out:scale keeps a removed or
// re-keyed row, and its focus, in the DOM for ~800ms before dropping it).
const RESTORE_EVERY = 100
const RESTORE_FOR = 1500

export function actionMenu(select: HTMLSelectElement) {
  const host = select.parentElement
  let timer: ReturnType<typeof setInterval> | undefined

  if (users++ === 0) {
    document.addEventListener('keydown', onAnyKey, true)
    document.addEventListener('pointerdown', onAnyPointer, true)
  }

  // Commands like Remove, Duplicate or Move down re-render or move the menu's row, which
  // drops focus to <body>; a keyboard user would restart from the top of the page. Put
  // focus back on this menu's button if it still exists, else the same-position sibling.
  function onChange() {
    if (lastInput !== 'key' || !host) return
    const cls = host.classList[0]
    const peers = () => cls ? [...document.getElementsByClassName(cls)].filter((el): el is HTMLElement => el.tagName === host.tagName) : []
    const index = peers().indexOf(host)
    const started = Date.now()
    clearInterval(timer)
    timer = setInterval(() => {
      // a click since then means the user moved on: don't pull focus back
      if (lastInput !== 'key' || Date.now() - started > RESTORE_FOR) return clearInterval(timer)
      const active = document.activeElement
      if (active && active !== document.body) return // still on the menu, or a dialog it opened
      if (host.isConnected) return host.focus()
      const live = peers()
      if (index >= 0 && live.length) live[Math.min(index, live.length - 1)].focus()
    }, RESTORE_EVERY)
  }

  // only while the select itself has focus: an open base-select picker moves focus
  // to its options, and those keys must keep moving through the list
  function onKeydown(e: KeyboardEvent) {
    if (e.target !== select || !commitsOnClosedSelect(e)) return
    e.preventDefault()
    openPicker(select)
  }

  function onHostClick(e: MouseEvent) {
    if (e.target !== host) return
    e.preventDefault()
    openPicker(select)
  }

  select.addEventListener('keydown', onKeydown)
  select.addEventListener('change', onChange)
  host?.addEventListener('click', onHostClick)

  return {
    destroy() {
      select.removeEventListener('keydown', onKeydown)
      select.removeEventListener('change', onChange)
      // pending focus restores stay: Remove / Duplicate destroy this very menu
      if (--users === 0) {
        document.removeEventListener('keydown', onAnyKey, true)
        document.removeEventListener('pointerdown', onAnyPointer, true)
      }
      host?.removeEventListener('click', onHostClick)
    },
  }
}
