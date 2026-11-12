import { STARS } from './starMap.js'

// A feast of shooting stars, instead of the falling leaves, when the 3rd
// Pomodoro unlocks a quote while the stars are out (night, and dusk or dawn
// while stars still show). Same lifetime as the leaves: from the unlock,
// through the long break, gone when the next Focus starts.
//
// Drawn in the painting's own 1542x946 coordinates inside .painting-frame,
// behind Naval and the legibility overlay, so they stay far in the
// background, behind the ring, the tabs and the card. Seen only through the
// open-sky mask (sky-mask-v1.png): they streak across open sky and slip
// behind the leaves, the mountains and Naval, never over them.
//
// Like a real meteor shower, every streak flies away from one radiant point
// high above the top left of the painting. Each one is centred on a star of
// the night sky (starMap.js), so it always crosses open sky mid-flight, and
// none pass through the quiet space around the timer. Pure CSS animation,
// built once from a seeded generator so a re-render never reshuffles them,
// and hidden entirely under prefers-reduced-motion.

const RADIANT = { x: -150, y: -320 }
const COUNT = 44

// Small seeded PRNG (mulberry32), as in FallingLeaves.jsx.
function seeded(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildMeteors() {
  const random = seeded(16)
  // Spread over the whole sky: every few stars along the map, so the left
  // sky, the gaps in the canopy and the right sky all get their share.
  const anchors = STARS.filter((_, i) => i % Math.floor(STARS.length / COUNT) === 0).slice(0, COUNT)
  return anchors.map(([x, y], i) => {
    const dx = x - RADIANT.x
    const dy = y - RADIANT.y
    const distance = Math.hypot(dx, dy)
    const ux = dx / distance
    const uy = dy / distance
    // About one in six is a bright fireball: longer, thicker, with a glow.
    const bright = random() < 0.17
    const travel = (bright ? 380 : 230) + random() * 160
    const length = (bright ? 170 : 90) + random() * 70
    // Starts a little before the star so it's mid-flight when it crosses it.
    const start = { x: x - ux * travel * 0.55, y: y - uy * travel * 0.55 }
    // A cycle of 3.5 to 8 seconds; the flight is the first 16% of it, so
    // about 0.6 to 1.3 seconds. With 44 lanes, several streak at any moment.
    const cycle = 3.5 + random() * 4.5
    return {
      key: i,
      x: start.x,
      y: start.y,
      angle: (Math.atan2(uy, ux) * 180) / Math.PI,
      travel,
      length,
      width: bright ? 3.4 : 1.6 + random() * 0.9,
      bright,
      cycle,
      // Negative delays: the shower is already under way when it appears.
      delay: -random() * cycle,
    }
  })
}

export const METEORS = buildMeteors()

export default function ShootingStars({ opacity = 1 }) {
  return (
    <svg
      className="shooting-stars"
      viewBox="0 0 1542 946"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        {/* Tail to head along x, from -1 to 0 (each streak is scaled to
            its length): clear at the tail, white-gold at the head. */}
        <linearGradient id="meteor-tail" gradientUnits="userSpaceOnUse" x1="-1" y1="0" x2="0" y2="0">
          <stop offset="0%" stopColor="#cdd8f2" stopOpacity="0" />
          <stop offset="70%" stopColor="#e9eefb" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#fffaf0" stopOpacity="1" />
        </linearGradient>
        <radialGradient id="meteor-head">
          <stop offset="0%" stopColor="#fffaf0" stopOpacity="1" />
          <stop offset="100%" stopColor="#fffaf0" stopOpacity="0" />
        </radialGradient>
        <mask id="meteor-sky" maskUnits="userSpaceOnUse" x="0" y="0" width="1542" height="946">
          <image href="/sky-mask-v1.png" x="0" y="0" width="1542" height="946" preserveAspectRatio="none" />
        </mask>
      </defs>
      <g className="shooting-stars-fade" mask="url(#meteor-sky)" style={{ opacity }}>
        {METEORS.map((m) => (
          <g key={m.key} transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) rotate(${m.angle.toFixed(1)})`}>
            <g
              className="meteor"
              style={{
                animationDuration: `${m.cycle.toFixed(2)}s`,
                animationDelay: `${m.delay.toFixed(2)}s`,
                '--meteor-travel': `${m.travel.toFixed(0)}px`,
              }}
            >
              {/* A tapered streak: a needle from the tail to the head. */}
              <path
                d="M-1 0 L0 -0.5 L0 0.5 Z"
                transform={`scale(${m.length.toFixed(0)} ${m.width.toFixed(2)})`}
                fill="url(#meteor-tail)"
              />
              <circle r={m.width * (m.bright ? 2.2 : 1.4)} fill="url(#meteor-head)" />
            </g>
          </g>
        ))}
      </g>
    </svg>
  )
}

