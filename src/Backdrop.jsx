import { memo, useEffect, useState } from 'react'
import FallingLeaves from './FallingLeaves.jsx'
import { previewTime } from './preview.js'
import { STARS } from './starMap.js'
import { PHASES, PHASE_LOOKS, minutesOfDay, mixLook, phaseWeights, soloWeights } from './timeOfDay.js'

// The painting both eyes states share in every phase that has no painted
// version of its own (all of them, for now: see PHASE_LOOKS).
const DEFAULT_PAINTINGS = {
  closed: {
    src: '/naval-meditating-1542.jpg',
    srcSet: '/naval-meditating-800.jpg 800w, /naval-meditating-1542.jpg 1542w',
  },
  open: {
    src: '/naval-open-eyes-1542.jpg',
    srcSet: '/naval-open-eyes-800.jpg 800w, /naval-open-eyes-1542.jpg 1542w',
  },
}

// Colour grading per phase: each name is a full-screen layer in App.css
// (.tint-<name>), blended over the painting. Separate elements, not one
// wrapper, because a wrapper with opacity would cut them off from the
// painting they blend with. A phase with its own paintings skips these.
const TINT_LAYERS = {
  night: ['night-hue', 'night-shade', 'night-moonlight'],
  dawn: ['dawn-cool', 'dawn-sky'],
  day: [],
  golden: ['golden-warm', 'golden-sun'],
  dusk: ['dusk-hue', 'dusk-shade'],
}

// Where the moon hangs, in painting space: in the open sky right of Naval,
// between the foliage and the trunk. On narrow portrait screens that part
// of the painting is cropped off; the night grading still reads as night.
const MOON = { x: 1062, y: 318, r: 17 }

function useTimeOfDayWeights() {
  const [override] = useState(previewTime)
  const read = () => {
    if (override?.phase) return soloWeights(override.phase)
    return phaseWeights(override?.minutes ?? minutesOfDay(new Date()))
  }
  const [weights, setWeights] = useState(read)

  useEffect(() => {
    if (override) return undefined
    // Once a minute is plenty: a handover takes an hour, and the CSS
    // transitions smooth each small step, so it never visibly moves.
    const tick = () => setWeights(read())
    const id = setInterval(tick, 60 * 1000)
    // Back from a sleeping laptop or a background tab: catch up (the CSS
    // transition still glides there over a minute and a half).
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [override])

  return weights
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

// Stars and moon, drawn in the painting's own 1542x946 coordinates inside
// .painting-frame, which is sized and placed exactly like the cropped
// painting. So the stars stay in the open sky at every screen shape.
function NightSky({ stars, moon }) {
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
        <mask id="moon-crescent">
          <circle cx={MOON.x} cy={MOON.y} r={MOON.r} fill="#fff" />
          <circle cx={MOON.x + MOON.r * 0.5} cy={MOON.y - MOON.r * 0.25} r={MOON.r * 0.92} fill="#000" />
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
      <g className="night-moon" style={{ opacity: moon }}>
        <circle cx={MOON.x} cy={MOON.y} r={MOON.r * 6} fill="url(#moon-glow)" />
        <circle cx={MOON.x} cy={MOON.y} r={MOON.r} fill="#f1ecdc" mask="url(#moon-crescent)" />
      </g>
    </svg>
  )
}

// Everything behind the timer: the painting, graded for the visitor's time
// of day, the night sky, the legibility overlay and the falling leaves.
// Memoised: App re-renders every second, this only needs to when its two
// props flip or the clock moves on a minute.
function Backdrop({ eyesOpen, showLeaves }) {
  const weights = useTimeOfDayWeights()
  const look = mixLook(weights)
  const showSky = look.stars > 0 || look.moon > 0

  return (
    <div
      className="backdrop"
      aria-hidden="true"
      style={{
        '--grade-brightness': look.imageBrightness.toFixed(3),
        '--grade-saturate': look.imageSaturate.toFixed(3),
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

      {/* Lined up with the painting (see NightSky), so the warm sun glow
          and the moonlight sit behind Naval's head on every screen. */}
      <div className="painting-frame">
        {PHASES.filter((phase) => !PHASE_LOOKS[phase].paintings).flatMap((phase) =>
          TINT_LAYERS[phase].map((layer) => (
            <div key={layer} className={`tint tint-${layer}`} style={{ opacity: weights[phase] }} />
          )),
        )}
        {showSky && <NightSky stars={look.stars} moon={look.moon} />}
      </div>

      <div className="backdrop-overlay" />
      {showLeaves && <FallingLeaves />}
    </div>
  )
}

export default memo(Backdrop)
