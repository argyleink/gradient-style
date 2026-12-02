// "Add a color" should leave the cursor in the new stop's color field with its text
// selected, so the next paste or typed color replaces the random placeholder (#51).
export function focusNewestStopColor(root: ParentNode = document): HTMLInputElement | null {
  const fields = root.querySelectorAll<HTMLInputElement>('.stop .color-string')
  const input = fields[fields.length - 1]
  if (!input) return null

  // focus first without the browser's instant jump, then bring it into view ourselves
  input.focus({ preventScroll: true })
  input.select()

  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  input.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' })

  return input
}
