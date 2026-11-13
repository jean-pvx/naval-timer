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
// - naval: the same for Naval himself, who sits on top of every tint (cut
//   out with his silhouette mask) so he's always the clearest thing on
//   screen. Day matches image exactly. His coloured light per phase is
//   .naval-light-<phase> in App.css.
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
    naval: { brightness: 0.9, saturate: 0.88 },
    leaves: { brightness: 0.55, saturate: 0.6 },
    stars: 1,
    moon: 1,
    paintings: null,
  },
  dawn: {
    image: { brightness: 0.74, saturate: 0.8 },
    naval: { brightness: 0.82, saturate: 0.88 },
    leaves: { brightness: 0.85, saturate: 0.85 },
    stars: 0.25,
    moon: 0.35,
    paintings: null,
  },
  day: {
    image: { brightness: 0.78, saturate: 0.9 },
    naval: { brightness: 0.78, saturate: 0.9 },
    leaves: { brightness: 1, saturate: 1 },
    stars: 0,
    moon: 0,
    paintings: null,
  },
  golden: {
    image: { brightness: 0.88, saturate: 1.05 },
    naval: { brightness: 0.88, saturate: 0.94 },
    leaves: { brightness: 1.05, saturate: 1.05 },
    stars: 0,
    moon: 0,
    paintings: null,
  },
  dusk: {
    image: { brightness: 0.68, saturate: 0.82 },
    naval: { brightness: 0.84, saturate: 0.88 },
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
    navalBrightness: mix((l) => l.naval.brightness),
    navalSaturate: mix((l) => l.naval.saturate),
    leavesBrightness: mix((l) => l.leaves.brightness),
    leavesSaturate: mix((l) => l.leaves.saturate),
    stars: mix((l) => l.stars),
    moon: mix((l) => l.moon),
  }
}

// A clock time that stands for each phase, for the ?time=night previews:
// where the moon is when a phase is held still.
export const PHASE_PREVIEW_MINUTES = {
  night: 22 * 60,
  dawn: 6 * 60 + 30,
  day: 12 * 60,
  golden: 18 * 60,
  dusk: 19 * 60 + 45,
}

// The moon's path across the night sky, in 1542x946 painting space. Like a
// real moon it rises on the left, arcs over the top of the sky and sets on
// the right, moving at an even angular speed, on the same fixed local clock
// as the phases (no location lookup). A full moon on a tall arc: it rises
// from behind the far mountains left of Naval, climbs through the canopy,
// peaks above the top of the screen around 1am (only its light comes in
// then, by design) and comes down through the branches to set behind the
// mountain on the right. The open-sky mask (sky-mask-v2.png,
// scripts/make-scene-masks.py) hides it wherever the leaves, the
// mountains or Naval stand in front of it, so it's only ever seen in open sky.
export const MOON_RISE = 19 * 60 + 30
export const MOON_SET = 6 * 60 + 30
export const MOON_ARC = { cx: 775, cy: 600, rx: 300, ry: 562, r: 30 }

const NIGHT_LENGTH = (MOON_SET - MOON_RISE + DAY_MINUTES) % DAY_MINUTES

// Where the moon is at a minute of the day: { x, y } in painting space, and
// up (false while it's below the horizon, through the day). Continuous
// while it's up; it moves under 2px a minute.
export function moonPosition(minutes, arc = MOON_ARC) {
  const m = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
  const sinceRise = (m - MOON_RISE + DAY_MINUTES) % DAY_MINUTES
  const up = sinceRise <= NIGHT_LENGTH
  // Through the day it carries on below the horizon, out of sight.
  const angle = Math.PI * (up ? sinceRise / NIGHT_LENGTH : 1 + (sinceRise - NIGHT_LENGTH) / NIGHT_LENGTH)
  return {
    x: arc.cx - arc.rx * Math.cos(angle),
    y: arc.cy - arc.ry * Math.sin(angle),
    up,
  }
}

// Naval's head in painting space. Near it the moon's glow fades, so the
// moon passing over him never brings back a glow behind his head.
export const NAVAL_HEAD = { x: 770, y: 275 }

// The moon's glow strength (0.2 to 1) at a point: dimmer close to his head.
export function moonGlowNear({ x, y }) {
  const distance = Math.hypot(x - NAVAL_HEAD.x, y - NAVAL_HEAD.y)
  return Math.min(1, Math.max(0.2, (distance - 90) / 150))
}

// When the 3rd Pomodoro unlocks a quote: how much of the reward is the
// shooting-star shower (1) rather than the falling leaves (0). Shooting
// stars whenever the stars are out (night, and dusk and dawn while stars
// still show); leaves in the day and at golden hour. Through a crossfade
// one hands over to the other (leaves at 1 - this), never both at full.
export const SHOWER_FULL_AT_STARS = 0.25

export function showerWeight(look) {
  return Math.min(1, Math.max(0, look.stars / SHOWER_FULL_AT_STARS))
}
