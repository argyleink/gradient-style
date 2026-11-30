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

export function actionMenu(select: HTMLSelectElement) {
  const host = select.parentElement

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
  host?.addEventListener('click', onHostClick)

  return {
    destroy() {
      select.removeEventListener('keydown', onKeydown)
      host?.removeEventListener('click', onHostClick)
    },
  }
}
