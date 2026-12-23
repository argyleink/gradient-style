import { gradient_type, gradient_space, gradient_interpolation, gradient_repeating, gradient_stops } from '../store/gradient'
import { linear_angle, linear_named_angle } from '../store/linear'
import { radial_shape, radial_position, radial_named_position, radial_size } from '../store/radial'
import { conic_angle, conic_position, conic_named_position } from '../store/conic'
import type { ParsedGradient } from './parseGradient'
import { updateStops } from '../utils/stops'
import { namedPosToPercent } from '../utils/radial'
import type { Writable } from 'svelte/store'

function toDegreesString(valueWithUnit: string): string {
  if (!valueWithUnit) return '0'
  const v = valueWithUnit.trim().toLowerCase()
  let deg: number
  if (v.endsWith('deg')) {
    deg = parseFloat(v.replace('deg',''))
  } else if (v.endsWith('turn')) {
    deg = parseFloat(v.replace('turn','')) * 360
  } else if (v.endsWith('grad')) {
    // before `rad`, which it also ends with
    deg = parseFloat(v.replace('grad','')) * 0.9
  } else if (v.endsWith('rad')) {
    deg = parseFloat(v.replace('rad','')) * (180 / Math.PI)
  } else {
    // assume degrees if unitless numeric
    deg = parseFloat(v)
  }
  if (isNaN(deg)) return '0'
  // format: trim insignificant decimals
  const fixed = deg.toFixed(4)
  return String(parseFloat(fixed))
}

function normalizeNamedPosition(name: string): string {
  const map: Record<string,string> = {
    'top center': 'top',
    'bottom center': 'bottom',
    'left center': 'left',
    'right center': 'right',
  }
  return map[name] || name
}

// the position stores hold unitless percentages (`30`), the output appends the `%`
function stripPct(v: string | null): any {
  return v == null ? null : String(v).replace(/%$/, '')
}

// Every branch leaves numeric x/y behind. Null x/y (a leftover of a previous import) is what
// the position sliders coerce to 0, and the stores read 0,0 back as `top left`, so a 2nd import
// would land in the corner instead of where the pasted CSS put it.
function applyPosition(
  named: Writable<string>,
  position: Writable<any>,
  parsed?: { namedPosition?: string | null; position?: { x: string | null; y: string | null } },
) {
  if (parsed?.namedPosition) {
    const name = normalizeNamedPosition(parsed.namedPosition)
    named.set(name)
    position.set(namedPosToPercent(name))
  } else if (parsed?.position?.x == null) {
    // no usable position (none given, or one the percentage controls can't hold): center
    named.set('center')
    position.set({ x: 50, y: 50 })
  } else {
    // '--' = custom position; a named 'center' would win over x/y in the output
    named.set('--')
    position.set({ x: stripPct(parsed.position.x), y: stripPct(parsed.position.y) })
  }
}

// CSS Images 4 / Color 4: with no `in <space>`, a gradient whose stops are all legacy sRGB
// colors (hex, named, rgb[a](), hsl[a](), hwb()) interpolates in gamma-encoded sRGB, like it
// always has; any other color syntax makes the default Oklab.
const LEGACY_COLOR_RE = /^(?:#[0-9a-f]{3,8}|[a-z]+|(?:rgba?|hsla?|hwb)\(.*\))$/i
export function defaultSpace(parsed: Pick<ParsedGradient, 'stops'>): 'srgb' | 'oklab' {
  const colors = parsed.stops.flatMap(s => (s.kind === 'stop' ? [s.color.trim()] : []))
  // relative colors (`rgb(from ...)`) and `none` components are modern syntax even in rgb()/hsl()
  return colors.every(c => LEGACY_COLOR_RE.test(c) && !/\b(?:from|none)\b/i.test(c)) ? 'srgb' : 'oklab'
}

// `xyz` is an alias of `xyz-d65`, the only XYZ the space picker offers
function normalizeSpace(space?: string): string | undefined {
  return space === 'xyz-d65' ? 'xyz' : space
}

// An omitted <radial-shape> is a circle when the size is one length, otherwise an ellipse
export function defaultShape(size?: string | null): 'circle' | 'ellipse' {
  return size && /^\S+$/.test(size) && !/^(closest|farthest)-/.test(size) && !size.endsWith('%') ? 'circle' : 'ellipse'
}

// Browsers count a hint as a position when they space out the stops that have none:
// `red, 20%, blue, lime` puts blue halfway between 20% and 100%, at 60%. The editor spaces stops
// evenly over the whole line, so write those positions down. Without hints the two mostly agree
// and the stops stay automatic; lengths (`10px`) can't be placed without the box size.
function placeAroundHints(stops: any[]): any[] {
  if (!stops.some(s => s.kind === 'hint')) return stops
  const given = stops.map(s => (s.kind === 'hint' ? [s.percentage] : [s.position1, s.position2].filter(v => v != null)))
  if (given.flat().some(v => !Number.isFinite(Number(v)))) return stops

  // CSS Images 3 fixup: the ends default to 0% and 100%, and nothing sits before an earlier position
  let floor = -Infinity
  const placed = given.map((positions, i) => {
    if (!positions.length && i > 0 && i < stops.length - 1) return null
    const values = positions.length ? positions.map(Number) : [i === 0 ? 0 : 100]
    const start = Math.max(floor, values[0])
    floor = Math.max(start, ...values)
    return { start, end: floor }
  })
  return stops.map((s, i) => {
    if (placed[i]) return s
    let from = i, to = i
    while (!placed[from]) from--
    while (!placed[to]) to++
    const start = placed[from]!.end
    const pos = start + ((placed[to]!.start - start) * (i - from)) / (to - from)
    return { ...s, position1: String(parseFloat(pos.toFixed(4))) }
  })
}

export function applyParsedToStores(parsed: ParsedGradient, opts?: { clearLayers?: boolean }) {
  gradient_type.set(parsed.type)
  gradient_repeating.set(!!parsed.repeating)
  // Whatever the pasted CSS leaves out gets the CSS default, never what the editor had before:
  // otherwise `in oklch` pasted over a `longer hue` preset comes back as a rainbow.
  gradient_space.set(normalizeSpace(parsed.space) ?? defaultSpace(parsed))
  gradient_interpolation.set(parsed.interpolation ?? 'shorter')

  if (parsed.type === 'linear') {
    if (parsed.linear?.angleKeyword) {
      // Just set the named angle - the store's subscriber will automatically
      // sync the numeric angle based on the nameToDeg mapping
      linear_named_angle.set(parsed.linear.angleKeyword)
    } else if (parsed.linear?.angleDeg) {
      // For numeric angles, set the angle value
      // The store will determine if it matches a named direction
      linear_angle.set(toDegreesString(parsed.linear.angleDeg))
    } else {
      // No angle specified, use default "to bottom" (180deg)
      linear_named_angle.set('to bottom')
    }
  } else if (parsed.type === 'radial') {
    radial_shape.set(parsed.radial?.shape ?? defaultShape(parsed.radial?.size))
    radial_size.set(parsed.radial?.size ?? 'farthest-corner')
    applyPosition(radial_named_position, radial_position, parsed.radial)
  } else if (parsed.type === 'conic') {
    const from = parsed.conic?.fromDeg ? toDegreesString(parsed.conic.fromDeg) : '0'
    conic_angle.set(from)
    applyPosition(conic_named_position, conic_position, parsed.conic)
  }

  // Normalize position values: strip % suffix to get numeric strings
  const normalizedStops = (parsed.stops as any[]).map(s => {
    if (s.kind === 'stop') {
      return {
        ...s,
        position1: s.position1 ? String(s.position1).replace(/%$/, '') : null,
        position2: s.position2 ? String(s.position2).replace(/%$/, '') : null,
      }
    } else if (s.kind === 'hint') {
      return {
        ...s,
        percentage: s.percentage ? String(s.percentage).replace(/%$/, '') : null,
      }
    }
    return s
  })

  // The editor keeps one hint between every pair of color stops: fill in the ones left out
  const stopsWithHints: any[] = []
  for (const s of placeAroundHints(normalizedStops)) {
    if (s.kind === 'stop' && stopsWithHints.at(-1)?.kind === 'stop') stopsWithHints.push({ kind: 'hint', percentage: null })
    stopsWithHints.push(s)
  }

  // normalize stops and compute autos/hints consistency
  gradient_stops.set(updateStops(stopsWithHints))
}

