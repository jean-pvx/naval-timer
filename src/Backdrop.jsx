import { memo, useEffect, useRef, useState } from 'react'
import FallingLeaves from './FallingLeaves.jsx'
import ShootingStars from './ShootingStars.jsx'
import { previewTime } from './preview.js'
import { STARS } from './starMap.js'
import { SUN_GLOW, SUN_GLOW_STOPS } from './sunGlow.js'
import {
  MOON_ARC,
  PHASES,
  PHASE_LOOKS,
  PHASE_PREVIEW_MINUTES,
  minutesOfDay,
  mixLook,
  moonGlowNear,
  moonPosition,
  phaseWeights,
  showerWeight,
  soloWeights,
} from './timeOfDay.js'

// The painting both eyes states share in every phase that has no painted
// version of its own (all of them, for now: see PHASE_LOOKS).
// mask: Naval's silhouette in that painting (scripts/make-scene-masks.py).
const DEFAULT_PAINTINGS = {
  closed: {
    src: '/naval-meditating-1542.jpg',
    srcSet: '/naval-meditating-800.jpg 800w, /naval-meditating-1542.jpg 1542w',
    mask: '/naval-mask-v2.png',
  },
  open: {
    src: '/naval-open-eyes-1542.jpg',
    srcSet: '/naval-open-eyes-800.jpg 800w, /naval-open-eyes-1542.jpg 1542w',
    mask: '/naval-open-eyes-mask-v2.png',
  },
}

// Colour grading per phase: each name is a full-screen layer in App.css
// (.tint-<name>), blended over the painting. Separate elements, not one
// wrapper, because a wrapper with opacity would cut them off from the
// painting they blend with. A phase with its own paintings skips these.
// None of them touch Naval: he's laid back on top (NavalCutout).
const TINT_LAYERS = {
  night: ['night-hue', 'night-shade'],
  dawn: ['dawn-cool', 'dawn-sky'],
  day: [],
  golden: ['golden-warm', 'golden-sun'],
  dusk: ['dusk-hue', 'dusk-shade', 'dusk-afterglow'],
}

// The sun's glow behind Naval belongs to the sun. These phases cancel it
// with the inverse of the glow measured from the painting (sunGlow.js):
// all of it at night, most of it at dusk and dawn. `lift` raises the cancel
// above the sun, so at dusk and dawn what's left of the glow sits low on
// the horizon, the sun just below it.
const SUN_CANCEL = {
  night: { strength: 1, lift: 0 },
  dusk: { strength: 0.8, lift: 120 },
  dawn: { strength: 0.6, lift: 120 },
}

function sunCancelBackground(lift) {
  const outer = SUN_GLOW_STOPS[SUN_GLOW_STOPS.length - 1][0]
  const grey = (m) => {
    const v = Math.round(m * 255)
    return `rgb(${v}, ${v}, ${v})`
  }
  const stops = SUN_GLOW_STOPS.map(([radius, m]) => `${grey(m)} ${((radius / outer) * 100).toFixed(1)}%`)
  const pct = (value, of) => `${((value / of) * 100).toFixed(2)}%`
  const size = `${pct(outer * SUN_GLOW.aspect, 1542)} ${pct(outer, 946)}`
  const at = `${pct(SUN_GLOW.x, 1542)} ${pct(SUN_GLOW.y - lift, 946)}`
  return `radial-gradient(ellipse ${size} at ${at}, ${stops.join(', ')})`
}
const SUN_CANCEL_BACKGROUNDS = Object.fromEntries(
  Object.entries(SUN_CANCEL).map(([phase, { lift }]) => [phase, sunCancelBackground(lift)]),
)

// Naval's own light per phase (.naval-light-<phase> in App.css): moonlit at
// night, never darker or hazier than he needs to be. Day has none.
const NAVAL_LIGHTS = ['night', 'dawn', 'golden', 'dusk']

// The phase weights and the clock (minutes after midnight) the backdrop
// shows: the visitor's local time, or a ?time= preview held still.
function useTimeOfDay() {
  const [override] = useState(previewTime)
  const read = () => {
    if (override?.phase) {
      return { weights: soloWeights(override.phase), minutes: PHASE_PREVIEW_MINUTES[override.phase] }
    }
    const minutes = override?.minutes ?? minutesOfDay(new Date())
    return { weights: phaseWeights(minutes), minutes }
  }
  const [state, setState] = useState(read)

  useEffect(() => {
    if (override) return undefined
    // Once a minute is plenty: a handover takes an hour, and the CSS
    // transitions smooth each small step, so it never visibly moves.
    const tick = () => setState(read())
    const id = setInterval(tick, 60 * 1000)
    // Back from a sleeping laptop or a background tab: catch up (the CSS
    // transition still glides there over a minute and a half).
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [override])

  return state
}

// Eyes-closed and eyes-open images, both mounted so the eyes crossfade is
// instant and never waits on a fetch: only opacity toggles when eyesOpen
// flips (Focus ends -> eyes open; next Focus starts -> eyes close). The one
// not needed until the first session ends loads at low priority.
function PaintingPair({ paintings, eyesOpen }) {
  return (
    <>
      <img
        src={paintings.closed.src}
        srcSet={paintings.closed.srcSet}
        sizes="100vw"
        alt=""
        fetchPriority="high"
        className={`backdrop-image ${eyesOpen ? '' : 'backdrop-image-active'}`}
      />
      <img
        src={paintings.open.src}
        srcSet={paintings.open.srcSet}
        sizes="100vw"
        alt=""
        fetchPriority="low"
        className={`backdrop-image ${eyesOpen ? 'backdrop-image-active' : ''}`}
      />
    </>
  )
}

// Naval himself, laid back over every tint: the same paintings, cut to his
// silhouette (one mask per painting, since the eyes-open canvas sits a few
// pixels off), with his own gentler light per phase. So the grading darkens
// and tints the sky, the tree and the land, and he stays the clearest
// thing on screen in every phase and every crossfade. In the day he's
// pixel-identical to the painting beneath. The eyes crossfade runs here too.
function NavalCutout({ paintings, eyesOpen, weights, opacity }) {
  return (
    <div className="naval" style={{ opacity }}>
      {['closed', 'open'].map((state) => (
        <div
          key={state}
          className={`naval-cut ${(state === 'open') === eyesOpen ? 'naval-cut-active' : ''}`}
          style={{ '--naval-mask': `url(${paintings[state].mask})` }}
        >
          <img
            src={paintings[state].src}
            srcSet={paintings[state].srcSet}
            sizes="100vw"
            alt=""
            fetchPriority={state === 'closed' ? 'high' : 'low'}
            className="naval-image"
          />
          {NAVAL_LIGHTS.map((phase) => (
            <div key={phase} className={`naval-light naval-light-${phase}`} style={{ opacity: weights[phase] }} />
          ))}
        </div>
      ))}
    </div>
  )
}

// Stars and moon, drawn in the painting's own 1542x946 coordinates inside
// .painting-frame, which is sized and placed exactly like the cropped
// painting. So the stars stay in the open sky at every screen shape.
//
// The moon follows its arc through the night (moonPosition), seen only
// through the open-sky mask: it comes up from behind the mountains, slips
// behind leaves and Naval's hair rather than over them, and sets behind the
// far ridge. The clock moves it once a minute and a one-minute linear glide
// carries it there, so it travels steadily. After a long jump (a laptop
// waking up), it moves straight to its new place instead of flying across
// the sky.
function NightSky({ stars, moon, moonAt }) {
  const last = useRef(moonAt)
  const jump = Math.hypot(moonAt.x - last.current.x, moonAt.y - last.current.y)
  last.current = moonAt
  const { r } = MOON_ARC

  return (
    <svg className="night-sky" viewBox="0 0 1542 946" preserveAspectRatio="none">
      <defs>
        <radialGradient id="moon-glow">
          <stop offset="0%" stopColor="#dfe6f5" stopOpacity="0.55" />
          <stop offset="35%" stopColor="#b9c6e4" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#b9c6e4" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="star-glow">
          <stop offset="0%" stopColor="#fff8ea" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fff8ea" stopOpacity="0" />
        </radialGradient>
        {/* The mask's leaf edges are hard pixels; a slight blur lets the
            branches cut across the moon like paint instead of jagged blocks. */}
        <filter id="open-sky-soften" x="0" y="0" width="100%" height="100%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
        <mask id="open-sky" maskUnits="userSpaceOnUse" x="0" y="0" width="1542" height="946">
          <image
            href="/sky-mask-v2.png"
            x="0"
            y="0"
            width="1542"
            height="946"
            preserveAspectRatio="none"
            filter="url(#open-sky-soften)"
          />
        </mask>
      </defs>
      <g className="night-stars" style={{ opacity: stars }}>
        {[0, 1, 2].map((group) => (
          <g key={group} className={`star-twinkle star-twinkle-${group}`}>
            {STARS.filter((star) => star[4] === group).map(([x, y, r, alpha, , bright]) =>
              bright ? (
                <g key={`${x}-${y}`} opacity={alpha}>
                  <circle cx={x} cy={y} r={r * 3.2} fill="url(#star-glow)" opacity="0.5" />
                  <circle cx={x} cy={y} r={r} fill="#fff8ea" />
                </g>
              ) : (
                <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#f4f1ea" opacity={alpha} />
              ),
            )}
          </g>
        ))}
      </g>
      {moonAt.up && (
        <g className="night-moon" style={{ opacity: moon }} mask="url(#open-sky)">
          <g
            className={`moon ${jump > 8 ? 'moon-jump' : ''}`}
            style={{ transform: `translate(${moonAt.x.toFixed(2)}px, ${moonAt.y.toFixed(2)}px)` }}
          >
            <circle
              className="moon-glow"
              cx="0"
              cy="0"
              r={r * 6}
              fill="url(#moon-glow)"
              style={{ opacity: moonGlowNear(moonAt) }}
            />
            {/* The full moon: a texture made by scripts/make-moon.py, its
                disc (radius 114 of 240px) scaled to radius r here. */}
            <image
              href="/moon-v1.png"
              x={-r * (120 / 114)}
              y={-r * (120 / 114)}
              width={r * (240 / 114)}
              height={r * (240 / 114)}
            />
          </g>
        </g>
      )}
    </svg>
  )
}

// Everything behind the timer: the painting, graded for the visitor's time
// of day, the night sky, Naval on top of it all, the legibility overlay and
// the reward once the 3rd Pomodoro unlocks a quote: falling leaves by day,
// a shower of shooting stars while the stars are out, handing over through
// a crossfade (showerWeight). ?leaves=1 and ?shooting=1 force one on for a
// preview. Memoised: App re-renders every second, this only needs to when
// its props flip or the clock moves on a minute.
function Backdrop({ eyesOpen, reward, forceLeaves, forceShooting }) {
  const { weights, minutes } = useTimeOfDay()
  const look = mixLook(weights)
  const showSky = look.stars > 0 || look.moon > 0
  const shower = showerWeight(look)
  const leavesOpacity = forceLeaves ? 1 : reward ? 1 - shower : 0
  const showerOpacity = forceShooting ? 1 : reward ? shower : 0
  // A painted phase (option B) has its own Naval: the cutout fades out
  // under it.
  const painted = PHASES.reduce((sum, phase) => sum + (PHASE_LOOKS[phase].paintings ? weights[phase] : 0), 0)

  return (
    <div
      className="backdrop"
      aria-hidden="true"
      style={{
        '--grade-brightness': look.imageBrightness.toFixed(3),
        '--grade-saturate': look.imageSaturate.toFixed(3),
        '--naval-brightness': look.navalBrightness.toFixed(3),
        '--naval-saturate': look.navalSaturate.toFixed(3),
        '--leaves-brightness': look.leavesBrightness.toFixed(3),
        '--leaves-saturate': look.leavesSaturate.toFixed(3),
      }}
    >
      <PaintingPair paintings={DEFAULT_PAINTINGS} eyesOpen={eyesOpen} />

      {/* Painted versions of a phase (option B), laid over the shared
          painting with that phase's weight. None exist yet. */}
      {PHASES.filter((phase) => PHASE_LOOKS[phase].paintings && weights[phase] > 0).map((phase) => (
        <div key={phase} className="phase-painting" style={{ opacity: weights[phase] }}>
          <PaintingPair paintings={PHASE_LOOKS[phase].paintings} eyesOpen={eyesOpen} />
        </div>
      ))}

      {/* Lined up with the painting (see NightSky), so the sun glow and its
          cancelling sit behind Naval's head on every screen. */}
      <div className="painting-frame">
        {PHASES.filter((phase) => !PHASE_LOOKS[phase].paintings).flatMap((phase) => [
          ...TINT_LAYERS[phase].map((layer) => (
            <div key={layer} className={`tint tint-${layer}`} style={{ opacity: weights[phase] }} />
          )),
          SUN_CANCEL[phase] && (
            <div
              key={`${phase}-sun`}
              className="tint tint-sun-cancel"
              style={{
                background: SUN_CANCEL_BACKGROUNDS[phase],
                opacity: weights[phase] * SUN_CANCEL[phase].strength,
              }}
            />
          ),
        ])}
        {showSky && <NightSky stars={look.stars} moon={look.moon} moonAt={moonPosition(minutes)} />}
        {showerOpacity > 0 && <ShootingStars opacity={showerOpacity} />}
      </div>

      {painted < 1 && (
        <NavalCutout paintings={DEFAULT_PAINTINGS} eyesOpen={eyesOpen} weights={weights} opacity={1 - painted} />
      )}

      <div className="backdrop-overlay" />
      {leavesOpacity > 0 && (
        <div className="leaves-fade" style={{ opacity: leavesOpacity }}>
          <FallingLeaves />
        </div>
      )}
    </div>
  )
}

export default memo(Backdrop)
