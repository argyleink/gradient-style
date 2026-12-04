// Fine control for stop and hint positions (#84).
// Holding Alt (Option on macOS) while dragging or nudging a stop/hint
// moves it in 0.1% steps instead of whole percents.

export const FINE_STEP = 0.1
// pointer movement is scaled down in fine mode so tenths are reachable by hand
export const FINE_DRAG_SCALE = 0.1

export function isFine(e: { altKey?: boolean } | null | undefined): boolean {
  return !!e?.altKey
}

// round to whole percents, or to tenths in fine mode;
// always to tenths at most so float noise (30.000000000000004) never reaches the CSS
export function snapPercent(value: number, fine = false): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return n
  return fine ? Math.round(n * 10) / 10 : Math.round(n)
}

// keyboard nudge: keeps an existing decimal (16.5 -> 17.5) in normal mode,
// steps by 0.1 in fine mode
export function nudgePercent(value: number | string | null | undefined, dir: 1 | -1, fine = false): number {
  const n = parseFloat(String(value ?? 0)) || 0
  return Math.round((n + dir * (fine ? FINE_STEP : 1)) * 10) / 10
}

// start value of a drag: keep decimals so grabbing a 16.5% hint doesn't jump to 16
export function startPercent(value: number | string | null | undefined): number {
  const n = parseFloat(String(value ?? 0))
  return Number.isFinite(n) ? n : 0
}
