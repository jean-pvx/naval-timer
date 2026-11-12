// Leaves drifting down far behind Naval once the 3rd Pomodoro unlocks a
// quote. They stay through the long break and go when the next Focus starts
// (same lifetime as quoteUnlocked; ?leaves=1 forces them on for a preview).
// They sit just above .backdrop-overlay: under it, red on the red tree, they
// vanished entirely.
//
// Painterly, not vector: each leaf is a flat-brush dab like the painting's
// foliage. A blunt, loaded start that tapers into a ragged flick, a darker
// under-stroke peeking out below, bristle streaks dragged along its length
// and a paler highlight dab on top, all with edges frayed by a little noise.
// Under-stroke and highlight are darker and paler mixes of the main colour,
// the way the painting lays dark under bright and catches it with light.
//
// "depth" (0 = nearest, 1 = farthest) fakes distance: farther leaves are
// smaller, blurrier, fainter, slower and sway less. Shapes are built once
// from a seeded random generator, not Math.random() at render, so a
// re-render never reshuffles them mid-fall. Pure CSS animation, hidden
// entirely under prefers-reduced-motion.

// Colours measured with PIL from the painting. Mostly the tree (crimson,
// red, deep red, magenta, red-orange, orange) plus Naval's robe; then a few
// accents from elsewhere in the scene: gold from the sky, Naval's blue, the
// mauve of the far mountains, the cream of the sun's glow and the lake's
// teal. Reds ~50%, oranges ~33%, accents ~17%. The blue and purple are
// lifted a little from the measured #2d6b90 / #504663, which vanish against
// the dark scene. Each leaf's main colour follows these counts.
const NAVAL_BLUE = '#3d7ea3'
const MAUVE = '#7a6699'

export const LEAF_PALETTE = [
  { color: '#bc2a32', count: 25 }, // crimson (tree)
  { color: '#c14320', count: 12 }, // red (tree)
  { color: '#8a1a26', count: 8 }, // deep red (tree)
  { color: '#ac324b', count: 5 }, // magenta (tree, upper left)
  { color: '#e06c1a', count: 13 }, // red-orange (tree)
  { color: '#df861d', count: 11 }, // orange (tree)
  { color: '#de7715', count: 9 }, // robe orange
  { color: '#d9a83a', count: 4 }, // gold (sky)
  { color: NAVAL_BLUE, count: 4 }, // Naval's blue (always shiny)
  { color: MAUVE, count: 3 }, // mauve (mountains, always shiny)
  { color: '#f8ebd4', count: 3 }, // cream (sun glow)
  { color: '#468898', count: 3 }, // teal (lake)
]

// Under-stroke = the colour darkened, highlight = the colour lifted toward
// the sky's pale gold, so every hue gets the same layered paint look.
function mix(hex, target, amount) {
  const a = hex.match(/\w\w/g).map((h) => parseInt(h, 16))
  const b = target.match(/\w\w/g).map((h) => parseInt(h, 16))
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`
}
function tonesFor(color) {
  return { under: mix(color, '#1c100e', 0.4), main: color, light: mix(color, '#fff1d6', 0.38) }
}

const LEAF_COLORS = LEAF_PALETTE.flatMap(({ color, count }) => Array(count).fill(color))
const LEAF_COUNT = LEAF_COLORS.length // 100

// Small seeded PRNG (mulberry32): the same strokes on every visit.
function seeded(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const fmt = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`

// A closed outline through the midpoints of the given points: soft curves
// that still keep every bump and notch of the ragged edge.
function smoothClosed(points) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const n = points.length
  let d = `M${fmt(mid(points[n - 1], points[0]))}`
  for (let i = 0; i < n; i++) {
    d += `Q${fmt(points[i])} ${fmt(mid(points[i], points[(i + 1) % n]))}`
  }
  return `${d}Z`
}

// One flat-brush dab, laid left to right in a 40x40 box: thick where the
// brush lands, thinning to a ragged flick where it lifts off.
function dab(rand, { cx = 20, cy = 20, length = 32, width = 11, bend = 0, ragged = 1.3, steps = 11 }) {
  const top = []
  const bottom = []
  const x0 = cx - length / 2
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const x = x0 + t * length
    const y = cy + bend * Math.sin(Math.PI * t)
    const body = Math.sin(Math.PI * (0.08 + 0.92 * t)) ** 0.55 * (1 - 0.5 * t)
    const half = (width / 2) * body
    // Mostly outward bumps, with the odd bite taken out, like dry bristles.
    top.push([x + (rand() - 0.5) * 1.4, y - half - (rand() - 0.3) * ragged * body])
    bottom.push([x + (rand() - 0.5) * 1.4, y + half + (rand() - 0.3) * ragged * body])
  }
  return smoothClosed([...top, ...bottom.reverse()])
}

// A few streaks dragged along the dab, broken like paint skipping on canvas.
function streaks(rand, { length, width, bend }) {
  const x0 = 20 - length / 2
  return Array.from({ length: 5 }, (_, k) => {
    const offset = (k - 2) * width * 0.17 + (rand() - 0.5) * 0.8
    const start = x0 + rand() * length * 0.15
    const end = x0 + length * (0.6 + rand() * 0.35)
    const y = 20 + offset
    const d = `M${fmt([start, y])}Q${fmt([(start + end) / 2, y + bend * 1.6])} ${fmt([end, y + (rand() - 0.5)])}`
    const dash = [2 + rand() * 6, 0.6 + rand() * 1.6, 1 + rand() * 4, 0.6 + rand() * 1.2]
    return {
      d,
      dash: dash.map((n) => n.toFixed(1)).join(' '),
      width: (0.8 + rand() * 0.8).toFixed(2),
      dark: k === 4 || rand() < 0.2,
      opacity: (0.3 + rand() * 0.25).toFixed(2),
    }
  })
}

// Twelve stroke variants, shared by all leaves through <use>: from short,
// fat, round dabs to long thin flicks, straight or curled.
const DAB_VARIANTS = Array.from({ length: 12 }, (_, v) => {
  const rand = seeded(1009 + v * 7919)
  const length = 17 + rand() * 19
  const width = Math.min(length * 0.75, 7 + rand() * 12)
  const bend = (rand() - 0.5) * 11
  return {
    under: dab(rand, { cx: 21.5, cy: 22.4, length: length * 1.06, width: width * 1.1, bend, ragged: 2.6, steps: 8 }),
    main: dab(rand, { length, width, bend, ragged: 1.2 + rand() * 2.4, steps: 6 + Math.floor(rand() * 5) }),
    highlight: dab(rand, {
      cx: 20 - length * 0.1,
      cy: 20 - width * 0.2 + bend * 0.5,
      length: length * (0.5 + rand() * 0.15),
      width: width * 0.42,
      bend: bend * 0.5,
      ragged: 1.4,
      steps: 6,
    }),
    // A second, smaller catch of light near the tail.
    glint: dab(rand, {
      cx: 20 + length * 0.22,
      cy: 20 + width * 0.08 + bend * 0.8,
      length: length * 0.28,
      width: width * 0.22,
      ragged: 0.8,
      steps: 5,
    }),
    streaks: streaks(rand, { length, width, bend }),
  }
})

// Every property is drawn independently from a seeded generator, so the
// layout is the same on every visit but has no visible lattice. (Stepping x,
// delay and colour by fixed ratios made the leaves fall in clear diagonals.)
// x is stratified, one leaf per 1% column in shuffled order, so the screen
// fills evenly without any column bunching up.
const leafRand = seeded(4242)
function shuffled(list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(leafRand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
const SHINY_SHARE = 0.25 // a quarter shine; blue and mauve always do
const shuffledColors = shuffled(LEAF_COLORS)
const columns = shuffled(Array.from({ length: LEAF_COUNT }, (_, i) => i))
const alwaysShiny = (color) => color === NAVAL_BLUE || color === MAUVE
const extraShiny = new Set(
  shuffled(shuffledColors.map((c, i) => (alwaysShiny(c) ? -1 : i)).filter((i) => i >= 0)).slice(
    0,
    Math.max(0, Math.round(LEAF_COUNT * SHINY_SHARE) - shuffledColors.filter(alwaysShiny).length),
  ),
)
// Filling the screen: a third of the leaves are already partway down when
// they appear (negative delay, softened by the 2.5s fade-in of .leaves);
// the rest start from the top within 14s. Fall speed is unchanged.
const PREFALLEN_SHARE = 1 / 3
const START_WINDOW = 14 // seconds
const fallSeconds = (depth) => 22 + depth * 12
const LEAVES = shuffledColors.map((color, i) => {
  const depth = 0.25 + leafRand() * 0.75
  const delay =
    leafRand() < PREFALLEN_SHARE ? -leafRand() * fallSeconds(depth) * 0.8 : leafRand() * START_WINDOW
  return {
    x: ((columns[i] + leafRand()) / LEAF_COUNT) * 96 + 2,
    depth,
    delay,
    tones: tonesFor(color),
    variant: Math.floor(leafRand() * DAB_VARIANTS.length),
    // Own size on top of depth, and a squash or stretch, so no two match.
    scale: 0.65 + leafRand() * 0.7,
    stretch: 0.7 + leafRand() * 0.6,
    // A fixed lean and the odd mirrored stroke, so the shapes don't repeat.
    tilt: Math.round(leafRand() * 140 - 70),
    flip: leafRand() < 0.35,
    // Catches the sun now and then as it turns.
    shiny: alwaysShiny(color) || extraShiny.has(i),
  }
})

// Symbols, the clip for the streaks and the edge-fraying filter, defined
// once. Not display:none: some browsers then skip the filter and clip paths.
function LeafDefs() {
  return (
    <svg className="leaf-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {/* Noise nudges every edge by a pixel or so: soft, dry-brush edges
            instead of a clean vector outline. */}
        <filter id="leaf-fray" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.32" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {DAB_VARIANTS.map((variant, v) => (
          <clipPath key={v} id={`leaf-clip-${v}`}>
            <path d={variant.main} />
          </clipPath>
        ))}
        {DAB_VARIANTS.map((variant, v) => (
          <symbol key={v} id={`leaf-dab-${v}`} viewBox="0 0 40 40" overflow="visible">
            <g filter="url(#leaf-fray)">
              <path d={variant.under} style={{ fill: 'var(--leaf-under)' }} opacity="0.9" />
              <path d={variant.main} style={{ fill: 'var(--leaf-main)' }} />
              <g clipPath={`url(#leaf-clip-${v})`} fill="none" strokeLinecap="round">
                {variant.streaks.map((streak, k) => (
                  <path
                    key={k}
                    d={streak.d}
                    strokeWidth={streak.width}
                    strokeDasharray={streak.dash}
                    opacity={streak.opacity}
                    style={{ stroke: streak.dark ? 'var(--leaf-under)' : 'var(--leaf-light)' }}
                  />
                ))}
              </g>
              <path d={variant.highlight} style={{ fill: 'var(--leaf-light)' }} opacity="0.85" />
              <path d={variant.glint} style={{ fill: 'var(--leaf-light)' }} opacity="0.6" />
            </g>
          </symbol>
        ))}
      </defs>
    </svg>
  )
}

export default function FallingLeaves() {
  return (
    <div className="leaves">
      <LeafDefs />
      {LEAVES.map((leaf, i) => {
        const size = Math.round((30 - leaf.depth * 12) * leaf.scale) // ~12px to ~36px
        const fall = fallSeconds(leaf.depth) // seconds top to bottom
        const sway = 4.5 + leaf.depth * 2 // seconds per side-to-side swing
        return (
          <span
            key={i}
            className="leaf"
            style={{
              left: `${leaf.x}%`,
              animationDuration: `${fall}s`,
              animationDelay: `${leaf.delay}s`,
              '--leaf-opacity': (0.85 - leaf.depth * 0.3).toFixed(2),
              '--leaf-blur': `${(leaf.depth * 0.6).toFixed(2)}px`,
              '--leaf-sway': `${Math.round(22 - leaf.depth * 12)}px`,
            }}
          >
            <svg
              className={leaf.shiny ? 'leaf-shape leaf-shiny' : 'leaf-shape'}
              viewBox="0 0 40 40"
              width={size}
              height={size}
              style={{
                // Shiny leaves run a second animation (leaf-shine) beside the sway.
                animationDuration: leaf.shiny ? `${sway}s, 4.2s` : `${sway}s`,
                animationDelay: leaf.shiny
                  ? `${-Math.abs(leaf.delay)}s, ${(-Math.abs(leaf.delay) * 0.37).toFixed(1)}s`
                  : `${-Math.abs(leaf.delay)}s`,
                '--leaf-under': leaf.tones.under,
                '--leaf-main': leaf.tones.main,
                '--leaf-light': leaf.tones.light,
              }}
            >
              <use
                href={`#leaf-dab-${leaf.variant}`}
                transform={`rotate(${leaf.tilt} 20 20) translate(20 20) scale(1 ${leaf.stretch.toFixed(2)}) translate(-20 -20)${leaf.flip ? ' translate(40 0) scale(-1 1)' : ''}`}
              />
            </svg>
          </span>
        )
      })}
    </div>
  )
}
