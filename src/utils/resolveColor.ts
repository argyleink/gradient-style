// Page-supplied values: the editor's own custom properties must never stand in for the user's
const PAGE_VALUE_RE = /\b(?:var|env|attr)\(/i

/**
 * Ask the browser what a CSS color works out to, for valid colors colorjs.io can't parse:
 * `color-mix(in oklab, red, blue)`, `oklch(from red l c calc(h + 90))`...
 *
 * Returns null for invalid colors, and for ones that only have an answer on the page they came
 * from (`var(--brand)`, `currentColor`, `light-dark()`, `CanvasText`): it's computed under two
 * opposite text colors and color schemes, and has to come out the same in both.
 */
export function resolveColor(color: string): string | null {
  if (typeof document === 'undefined' || PAGE_VALUE_RE.test(color)) return null
  const probe = document.createElement('i')
  probe.style.color = color
  if (!probe.style.color) return null

  const page = document.createElement('div')
  page.hidden = true
  page.append(probe)
  document.body.append(page)
  try {
    const [light, dark] = [['light', 'rgb(1, 2, 3)'], ['dark', 'rgb(4, 5, 6)']].map(([scheme, text]) => {
      page.style.colorScheme = scheme
      page.style.color = text
      return getComputedStyle(probe).color
    })
    return light && light === dark ? light : null
  } finally {
    page.remove()
  }
}
