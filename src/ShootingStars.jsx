import { STARS } from './starMap.js'

// A feast of shooting stars, instead of the falling leaves, when the 3rd
// Pomodoro unlocks a quote while the stars are out (night, and dusk or dawn
// while stars still show). Same lifetime as the leaves: from the unlock,
// through the long break, gone when the next Focus starts.
//
// Drawn in the painting's own 1542x946 coordinates inside .painting-frame,
// behind Naval and the legibility overlay, so they stay far in the
// background, behind the ring, the tabs and the card. Seen only through the
// open-sky mask (sky-mask-v2.png): they streak across open sky and slip
// behind the leaves, the mountains and Naval, never over them.
//
// Streaks fly in mixed directions, some down to the right, some down to the
// left, at varied angles, so the sky never looks combed in one direction.
// Each one is centred on a star of
// the night sky (starMap.js), so it always crosses open sky mid-flight, and
// none pass through the quiet space around the timer. Pure CSS animation,
// built once from a seeded generator so a re-render never reshuffles them,
// and hidden entirely under prefers-reduced-motion.

// A light rain: several streak at once, but two in the air together never
// cross or pass close (crossing paths should feel like a rare sign, not the
// norm). All lanes share one CYCLE: each starts in its own slot, about 0.65s
// apart (half the first version's 44-lane storm), and a flight lasts FLIGHT
// seconds (the first 5% of the cycle: @keyframes meteor in App.css), so two
// or three are up together.
const COUNT = 36
export const CYCLE = 23
export const FLIGHT = CYCLE * 0.05
const SLOT = CYCLE / COUNT
// How close two streaks in the air together may come, in painting px.
export const CLEARANCE = 40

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
    // Always heading downward: 15-65 degrees below the horizon, to the
    // right or to the left, about half each way.
    const fall = ((15 + random() * 50) * Math.PI) / 180
    const leftward = random() < 0.5
    const ux = Math.cos(fall) * (leftward ? -1 : 1)
    const uy = Math.sin(fall)
    // One lane in six is a bright fireball: longer, thicker, with a glow.
    const bright = i % 6 === 2
    const travel = (bright ? 380 : 230) + random() * 160
    const length = (bright ? 170 : 90) + random() * 70
    // Starts a little before the star so it's mid-flight when it crosses it.
    const start = { x: x - ux * travel * 0.55, y: y - uy * travel * 0.55 }
    return {
      key: i,
      x: start.x,
      y: start.y,
      angle: (Math.atan2(uy, ux) * 180) / Math.PI,
      travel,
      length,
      width: bright ? 3.4 : 1.6 + random() * 0.9,
      bright,
      cycle: CYCLE,
    }
  })
}

// A streak's whole path in painting space: from its tail at launch to its
// head when it fades.
export function meteorPath(m) {
  const rad = (m.angle * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  return [
    { x: m.x - ux * m.length, y: m.y - uy * m.length },
    { x: m.x + ux * m.travel, y: m.y + uy * m.travel },
  ]
}

function pointToSegment(p, [a, b]) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(p.x - (a.x + k * dx), p.y - (a.y + k * dy))
}

function crosses([a, b], [c, d]) {
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
}

// The closest two streaks' paths come (0 if they cross).
export function pathGap(m1, m2) {
  const s1 = meteorPath(m1)
  const s2 = meteorPath(m2)
  if (crosses(s1, s2)) return 0
  return Math.min(...s1.map((p) => pointToSegment(p, s2)), ...s2.map((p) => pointToSegment(p, s1)))
}

// Seconds between two start times on the looping cycle.
export function apart(t1, t2) {
  const d = Math.abs(t1 - t2) % CYCLE
  return Math.min(d, CYCLE - d)
}

// Who flies when: each slot (with a little jitter, so the rhythm doesn't
// tick like a clock) goes to a lane, in shuffled order, that stays clear of
// every streak in the air at the same time.
function schedule(meteors, seed = 61) {
  const random = seeded(seed)
  const left = meteors.map((_, i) => i)
  for (let i = left.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[left[i], left[j]] = [left[j], left[i]]
  }
  const placed = []
  for (let slot = 0; slot < meteors.length; slot++) {
    const start = slot * SLOT + random() * SLOT * 0.4
    const clear = (lane) =>
      placed.every((other) => apart(start, other.start) >= FLIGHT || pathGap(meteors[lane], other) >= CLEARANCE)
    const pick = left.findIndex(clear)
    // A dead end: try the next shuffle (deterministic, found at build time).
    if (pick === -1) return schedule(meteors, seed + 1)
    const lane = left.splice(pick, 1)[0]
    // Negative delays: the shower is already under way when it appears.
    meteors[lane].delay = -start
    meteors[lane].start = start
    placed.push(meteors[lane])
  }
  return meteors
}

export const METEORS = schedule(buildMeteors())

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
          <image href="/sky-mask-v2.png" x="0" y="0" width="1542" height="946" preserveAspectRatio="none" />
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

