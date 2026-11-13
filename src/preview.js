// Hidden URL switches for previewing taste work without playing through the
// timer or waiting for the clock. Nothing links to them; they only change
// what's drawn, never the timer state, the streak or anything saved in
// localStorage. They combine: ?time=night&leaves=1.
//
//   ?leaves=1         show the falling leaves right away (normally they need
//                     3 finished Pomodoros), whatever the time of day
//   ?shooting=1       show the shooting-star shower right away, whatever the
//                     time of day (normally it replaces the leaves while the
//                     stars are out): try ?shooting=1&time=night
//   ?time=night       hold the backdrop in one phase: night, dawn, day,
//                     golden or dusk
//   ?time=20:30       pretend it's that local time (24-hour), e.g. to see a
//                     crossfade halfway
import { PHASES } from './timeOfDay.js'

function readParams() {
  try {
    return new URLSearchParams(window.location.search)
  } catch {
    return new URLSearchParams()
  }
}

export function previewLeaves() {
  return readParams().get('leaves') === '1'
}

export function previewShooting() {
  return readParams().get('shooting') === '1'
}

// { phase } or { minutes } (after midnight), or null to follow the clock.
export function previewTime() {
  const value = readParams().get('time')
  if (!value) return null
  if (PHASES.includes(value)) return { phase: value }
  const match = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (match && Number(match[1]) < 24 && Number(match[2]) < 60) {
    return { minutes: Number(match[1]) * 60 + Number(match[2]) }
  }
  return null
}
