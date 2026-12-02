import { updateStops } from './stops'
import { buildGradientStrings } from './gradientString'
import type { GradientLayer } from '../store/layers'

// "New random gradient" (#52): a fresh, good-looking single layer. Colors come from a hue
// scheme (analogous / complementary / triadic / split) in wide-gamut oklch so the HDR
// preview has something to show, lightness walks so neighbors never mud out, and the
// type, angle, position and color space are rolled too.

type Rng = () => number

const SCHEMES: Record<string, number[]> = {
  analogous: [0, 30, 60, 90],
  complementary: [0, 180, 20, 200],
  triadic: [0, 120, 240, 60],
  split: [0, 150, 210, 30],
}

const SPACES = ['oklch', 'oklab', 'oklch', 'lch', 'display-p3', 'srgb-linear']
const NAMED_POSITIONS = ['center', 'top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right']

const int = (rng: Rng, min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min
const pick = <T>(rng: Rng, list: T[]): T => list[Math.floor(rng() * list.length) % list.length]
const round = (n: number, places = 2) => Number(n.toFixed(places))

export function randomGradient(rng: Rng = Math.random, id = `layer-${Date.now()}-${Math.random().toString(36).slice(2)}`): GradientLayer {
  const roll = rng()
  const type = roll < 0.5 ? 'linear' : roll < 0.75 ? 'radial' : 'conic'

  const count = int(rng, 2, 4)
  const scheme = pick(rng, Object.keys(SCHEMES))
  const baseHue = int(rng, 0, 359)
  const hues = SCHEMES[scheme].slice(0, count).map(offset => (baseHue + offset + int(rng, -12, 12) + 360) % 360)

  // alternate light/dark-ish so every neighbor pair has contrast, then shuffle the start
  const lightStart = rng() < 0.5
  const colors = hues.map((h, i) => {
    const light = (i % 2 === 0) === lightStart
    const L = light ? int(rng, 78, 90) : int(rng, 50, 66)
    // very light colors run out of gamut fast, so they get less chroma than the darks
    const C = round(light ? 0.10 + rng() * 0.12 : 0.15 + rng() * 0.15)
    return `oklch(${L}% ${C} ${h})`
  })

  // conic sweeps read best when they come back around to the first color
  if (type === 'conic' && rng() < 0.6) colors.push(colors[0])

  const raw: any[] = []
  colors.forEach((color, i) => {
    if (i > 0) raw.push({ kind: 'hint', auto: null, percentage: null })
    raw.push({ kind: 'stop', color, auto: null, position1: null, position2: null })
  })

  const space = pick(rng, SPACES)
  const cylindrical = ['oklch', 'lch', 'hsl', 'hwb'].includes(space)
  const interpolation = cylindrical && rng() < 0.2 ? 'longer' : 'shorter'

  const positioned = rng() < 0.5
  const pos = positioned ? { x: int(rng, 10, 90), y: int(rng, 10, 90) } : { x: null, y: null }

  const layer: GradientLayer = {
    id,
    name: 'Layer',
    visible: true,
    type,
    space,
    interpolation,
    repeating: false,
    stops: updateStops(raw),
    linear: { named_angle: '--', angle: String(int(rng, 0, 359)) },
    radial: {
      shape: rng() < 0.5 ? 'circle' : 'ellipse',
      size: pick(rng, ['farthest-corner', 'farthest-corner', 'closest-side', 'farthest-side']),
      named_position: positioned ? '--' : pick(rng, NAMED_POSITIONS),
      position: { ...pos },
    },
    conic: {
      angle: String(int(rng, 0, 359)),
      named_position: positioned ? '--' : pick(rng, NAMED_POSITIONS),
      position: { ...pos },
    },
  }
  layer.cachedCss = buildGradientStrings(layer)
  return layer
}
