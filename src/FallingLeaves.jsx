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
// Every tone comes from the same ramp as LEAF_PALETTE, the way the painting
// lays crimson over deep red and catches it with orange.
//
// "depth" (0 = nearest, 1 = farthest) fakes distance: farther leaves are
// smaller, blurrier, fainter, slower and sway less. Shapes are built once
// from a seeded random generator, not Math.random() at render, so a
// re-render never reshuffles them mid-fall. Pure CSS animation, hidden
// entirely under prefers-reduced-motion.

// Colours and their shares measured from the tree's foliage in the
// painting's upper-left (sky excluded): mostly crimson, then red-orange,
// red, orange, deep red, and a rare touch of gold. The deep red is lifted a
// little from the measured #6c1120, which disappears against the dark scene.
// Each leaf's main colour follows these counts, so the proportions hold.
export const LEAF_PALETTE = [
  { color: '#bc2a32', count: 11 }, // crimson, ~40%
  { color: '#e06c1a', count: 5 }, // red-orange, ~19%
  { color: '#c14320', count: 4 }, // red, ~16%
  { color: '#df861d', count: 4 }, // orange, ~13%
  { color: '#8a1a26', count: 3 }, // deep red, ~12%
  { color: '#d9a83a', count: 1 }, // gold, rare
]

// The palette sorted dark to light. A leaf's under-stroke is the step below
// its colour and its highlight the step above. The two ends borrow from the
// painting itself: the measured #6c1120 shadow under deep red, and the pale
// gold of the sky by the sun over gold.
const TONE_RAMP = ['#6c1120', '#8a1a26', '#bc2a32', '#c14320', '#e06c1a', '#df861d', '#d9a83a', '#efc873']
function tonesFor(color) {
  const i = TONE_RAMP.indexOf(color)
  return { under: TONE_RAMP[i - 1], main: color, light: TONE_RAMP[i + 1] }
}

const LEAF_COLORS = LEAF_PALETTE.flatMap(({ color, count }) => Array(count).fill(color))
const LEAF_COUNT = LEAF_COLORS.length // 28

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

// Six stroke variants, shared by all leaves through <use>.
const DAB_VARIANTS = Array.from({ length: 6 }, (_, v) => {
  const rand = seeded(1009 + v * 7919)
  const length = 26 + rand() * 7
  const width = 12 + rand() * 4
  const bend = (rand() - 0.5) * 6
  return {
    under: dab(rand, { cx: 21.5, cy: 22.4, length: length * 1.06, width: width * 1.1, bend, ragged: 2.6, steps: 8 }),
    main: dab(rand, { length, width, bend, ragged: 2.2, steps: 8 }),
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

// Spread with the golden ratio so leaves never bunch up in one column or
// fall in sync, while staying deterministic.
const LEAVES = Array.from({ length: LEAF_COUNT }, (_, i) => ({
  x: ((i * 0.618034 + 0.05) % 1) * 96 + 2,
  depth: ((i * 0.381966 + 0.3) % 1) * 0.75 + 0.25,
  delay: ((i * 0.7548777) % 1) * 28,
  tones: tonesFor(LEAF_COLORS[(i * 11) % LEAF_COUNT]),
  variant: (i * 5) % DAB_VARIANTS.length,
  // A fixed lean and the odd mirrored stroke, so the six shapes don't repeat.
  tilt: Math.round(((i * 0.2763932) % 1) * 140 - 70),
  flip: i % 3 === 1,
}))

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
        const size = Math.round(30 - leaf.depth * 12) // 27px near, 18px far
        const fall = 22 + leaf.depth * 12 // seconds top to bottom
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
              className="leaf-shape"
              viewBox="0 0 40 40"
              width={size}
              height={size}
              style={{
                animationDuration: `${sway}s`,
                animationDelay: `${-leaf.delay}s`,
                '--leaf-under': leaf.tones.under,
                '--leaf-main': leaf.tones.main,
                '--leaf-light': leaf.tones.light,
              }}
            >
              <use
                href={`#leaf-dab-${leaf.variant}`}
                transform={`rotate(${leaf.tilt} 20 20)${leaf.flip ? ' translate(40 0) scale(-1 1)' : ''}`}
              />
            </svg>
          </span>
        )
      })}
    </div>
  )
}
