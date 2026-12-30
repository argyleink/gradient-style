import Color from 'colorjs.io'

export function parse_coords(coords: number): number {
  return Math.max(0, Math.min(100, coords))
}

// A gray has no hue, so converting it to hsl/hwb/lch leaves that channel missing (NaN in
// Color.js), and authors can write `none` themselves. The picker's sliders need a number,
// and CSS renders a missing channel as 0.
export function fillMissing(color: Color): Color {
  const filled = color.clone()
  filled.coords = filled.coords.map(c => Number.isNaN(Number(c)) ? 0 : c) as typeof filled.coords
  if (Number.isNaN(Number(filled.alpha))) filled.alpha = 0
  return filled
}

export function contrast_color(c: string): string {
  try {
    const color = new Color(c)

    // Prefer WCAG 2.1 contrast if available for best readability
    let whContrast: number
    let blContrast: number
    try {
      // Contrast ratios per WCAG 2.1
      // ColorJS: contrast(reference, method?)
      // Fall back to L* if the method isn't supported in the current environment
      // @ts-ignore - method overloads
      whContrast = color.contrast('white', 'WCAG21') ?? color.contrastLstar('white')
      // @ts-ignore - method overloads
      blContrast = color.contrast('black', 'WCAG21') ?? color.contrastLstar('black')
    } catch {
      whContrast = color.contrastLstar('white')
      blContrast = color.contrastLstar('black')
    }

    return whContrast > blContrast ? 'white' : 'black'
  } catch {
    return 'black'
  }
}

export function contrast_color_with_alpha(c: string) {
  try {
  const color = new Color(contrast_color(c))
  color.alpha = .6
  return color.to('oklch')
  } catch {
    return null
  }
}

export function contrast_color_prefer_white(c: string): string {
  try {
  const color = new Color(c)
  
  const whContrast = color.contrastLstar('white')

  return whContrast >= 8 || color.c.valueOf() > .1 ? 'white' : 'black'
  } catch {
    return 'black'
  }
}