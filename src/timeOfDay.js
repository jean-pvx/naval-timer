// The backdrop follows the visitor's local clock: night, dawn, day, golden
// hour and dusk. Pure functions only (no React, no DOM) so they're tested
// in timeOfDay.test.js. The drawing lives in Backdrop.jsx.
//
// Today every phase is the same painting under coloured light (option A in
// issue #6). To swap in a real painted version of a phase later (option B),
// give that phase a `paintings` entry in PHASE_LOOKS, with an eyes-closed and
// an eyes-open image at the identical 1542x946 crop. Backdrop.jsx then
// crossfades to those images during that phase and drops its tint layers.

export const PHASES = ['night', 'dawn', 'day', 'golden', 'dusk']

// Where one phase hands over to the next, in minutes after local midnight.
// Fixed hours, not real sunrise/sunset: no location needed, and close
// enough for a mood. Each handover is a slow crossfade centred on that time.
export const PHASE_CHANGES = [
  { at: 5 * 60 + 30, from: 'night', to: 'dawn' },
  { at: 7 * 60 + 30, from: 'dawn', to: 'day' },
  { at: 17 * 60, from: 'day', to: 'golden' },
  { at: 19 * 60, from: 'golden', to: 'dusk' },
  { at: 20 * 60 + 30, from: 'dusk', to: 'night' },
]

// Each handover runs 30 minutes either side of its time: an hour from one
// look to the next, so nobody sees it move during a 25-minute Focus.
export const CROSSFADE_MINUTES = 60

const DAY_MINUTES = 24 * 60
const smoothstep = (t) => t * t * (3 - 2 * t)

export function minutesOfDay(date) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60
}

// How much of each phase is showing at a given minute of the day, as
// { night, dawn, day, golden, dusk } weights that always sum to 1.
export function phaseWeights(minutes) {
  const m = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
  const weights = Object.fromEntries(PHASES.map((phase) => [phase, 0]))
  const half = CROSSFADE_MINUTES / 2

  for (const change of PHASE_CHANGES) {
    // Shortest signed distance on the 24-hour clock.
    let delta = m - change.at
    if (delta > DAY_MINUTES / 2) delta -= DAY_MINUTES
    if (delta < -DAY_MINUTES / 2) delta += DAY_MINUTES
    if (Math.abs(delta) < half) {
      const t = smoothstep((delta + half) / CROSSFADE_MINUTES)
      weights[change.from] = 1 - t
      weights[change.to] = t
      return weights
    }
  }

  // Outside every crossfade: the phase whose handover came last.
  let current = PHASE_CHANGES[PHASE_CHANGES.length - 1].to
  for (const change of PHASE_CHANGES) {
    if (m >= change.at) current = change.to
  }
  weights[current] = 1
  return weights
}

// A single phase at full strength: for the ?time=night preview.
export function soloWeights(phase) {
  return Object.fromEntries(PHASES.map((p) => [p, p === phase ? 1 : 0]))
}

// What each phase does to the scene.
// - image: CSS filter on the painting (brightness, saturate). Day is the
//   painting exactly as it looked before this feature.
// - leaves: the same for the falling leaves, so they sit in the scene's
//   light instead of glowing on a night sky.
// - stars / moon: how strongly the night sky shows (0 to 1).
// - paintings: null for a tint of the shared painting (option A). For a real
//   painted phase (option B), e.g.
//     paintings: {
//       closed: { src: '/naval-night-closed-1542.jpg', srcSet: '… 800w, … 1542w' },
//       open: { src: '/naval-night-open-1542.jpg', srcSet: '… 800w, … 1542w' },
//     }
//   The tint layers for that phase (.tint-<phase> in App.css) then switch off.
export const PHASE_LOOKS = {
  night: {
    image: { brightness: 0.64, saturate: 0.8 },
    leaves: { brightness: 0.55, saturate: 0.6 },
    stars: 1,
    moon: 1,
    paintings: null,
  },
  dawn: {
    image: { brightness: 0.74, saturate: 0.8 },
    leaves: { brightness: 0.85, saturate: 0.85 },
    stars: 0.25,
    moon: 0.35,
    paintings: null,
  },
  day: {
    image: { brightness: 0.78, saturate: 0.9 },
    leaves: { brightness: 1, saturate: 1 },
    stars: 0,
    moon: 0,
    paintings: null,
  },
  golden: {
    image: { brightness: 0.88, saturate: 1.05 },
    leaves: { brightness: 1.05, saturate: 1.05 },
    stars: 0,
    moon: 0,
    paintings: null,
  },
  dusk: {
    image: { brightness: 0.68, saturate: 0.82 },
    leaves: { brightness: 0.8, saturate: 0.85 },
    stars: 0.4,
    moon: 0.3,
    paintings: null,
  },
}

// The weighted mix of every number in PHASE_LOOKS: what's on screen right
// now, including halfway through a crossfade.
export function mixLook(weights, looks = PHASE_LOOKS) {
  const mix = (pick) => PHASES.reduce((sum, phase) => sum + weights[phase] * pick(looks[phase]), 0)
  return {
    imageBrightness: mix((l) => l.image.brightness),
    imageSaturate: mix((l) => l.image.saturate),
    leavesBrightness: mix((l) => l.leaves.brightness),
    leavesSaturate: mix((l) => l.leaves.saturate),
    stars: mix((l) => l.stars),
    moon: mix((l) => l.moon),
  }
}
