// Names and values for the handles drawn on the preview (linear line, radial line,
// conic ring). They're focusable and keyboard-driven, so screen readers need to hear
// what each one is and where it sits, not just "group".

type Stop = { kind: 'stop'; color: string; position1?: unknown; position2?: unknown; auto?: unknown }
type HintStop = { kind: 'hint'; percentage?: unknown; auto?: unknown }
type Entry = Stop | HintStop | { kind: string; [k: string]: unknown }

export type HandleProp = 'position1' | 'position2' | 'percentage'

// 1-based count of color stops up to and including `index`
export function stopOrdinal(stops: Entry[], index: number): number {
  let n = 0
  for (let i = 0; i <= index && i < stops.length; i++) if (stops[i]?.kind === 'stop') n++
  return n
}

function numeric(value: unknown): number | null {
  if (value == null || value === '') return null
  if (typeof value === 'string' && /[a-z]/i.test(value.replace(/%$/, ''))) return null
  const n = parseFloat(String(value))
  return Number.isFinite(n) ? n : null
}

function valueText(value: unknown, conic: boolean): string {
  const n = numeric(value)
  if (n == null) return value == null || value === '' ? 'auto' : String(value)
  const pct = `${parseFloat(n.toFixed(2))}%`
  return conic ? `${pct}, ${parseFloat(((n / 100) * 360).toFixed(1))} degrees` : pct
}

export function handleLabel(stops: Entry[], index: number, prop: HandleProp): string {
  const entry = stops[index] as Entry & Record<string, unknown>
  if (!entry) return ''
  if (prop === 'percentage') {
    const before = stopOrdinal(stops, index)
    return `Transition hint between stops ${before} and ${before + 1}`
  }
  const n = stopOrdinal(stops, index)
  const span = entry.position1 !== entry.position2
  const part = !span ? '' : prop === 'position1' ? ' start' : ' end'
  return `Stop ${n}${part}, ${entry.color}`
}

/** aria for one role="slider" handle on the gradient preview (role stays in the markup) */
export function handleAria(stops: Entry[], index: number, prop: HandleProp, { conic = false } = {}) {
  const entry = (stops[index] ?? {}) as Record<string, unknown>
  const raw = entry[prop] ?? entry.auto
  const now = numeric(raw)
  return {
    'aria-label': handleLabel(stops, index, prop),
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    'aria-valuenow': now ?? undefined,
    'aria-valuetext': valueText(raw, conic),
  }
}

export function stopColorLabel(stops: Entry[], index: number): string {
  const entry = stops[index] as Entry & Record<string, unknown>
  return `Edit stop ${stopOrdinal(stops, index)} color, ${entry?.color ?? ''}`
}

/**
 * Arrow keys move a radial/conic center like the X/Y sliders do: 1% a press,
 * 0.1% with Alt/Option, 10% with Shift; clamped to the sliders' -100..200 range.
 * Returns null for keys that don't move it.
 */
export function nudgeCenter(
  key: string,
  { x, y }: { x: number; y: number },
  { fine = false, coarse = false } = {},
): { x: number; y: number } | null {
  const step = fine ? 0.1 : coarse ? 10 : 1
  const delta: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  }
  const d = delta[key]
  if (!d) return null
  const clamp = (v: number) => Math.min(200, Math.max(-100, Math.round(v * 1e4) / 1e4))
  return { x: clamp(x + d[0]), y: clamp(y + d[1]) }
}

export function centerValueText(named: string | null | undefined, x: unknown, y: unknown): string {
  if (named && named !== '--') return named
  return `${valueText(x, false)} across, ${valueText(y, false)} down`
}
