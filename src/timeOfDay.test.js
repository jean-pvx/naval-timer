import { describe, expect, it } from 'vitest'
import {
  MOON_ARC,
  MOON_RISE,
  MOON_SET,
  NAVAL_HEAD,
  PHASES,
  PHASE_CHANGES,
  PHASE_LOOKS,
  PHASE_PREVIEW_MINUTES,
  mixLook,
  moonGlowNear,
  moonPosition,
  phaseWeights,
  showerWeight,
  soloWeights,
} from './timeOfDay.js'

const at = (h, m = 0) => h * 60 + m
const sum = (weights) => Object.values(weights).reduce((a, b) => a + b, 0)
const showing = (weights) => PHASES.filter((p) => weights[p] > 0)

describe('phaseWeights', () => {
  it('is a single phase away from any handover', () => {
    expect(phaseWeights(at(2))).toMatchObject({ night: 1 })
    expect(phaseWeights(at(6, 30))).toMatchObject({ dawn: 1 })
    expect(phaseWeights(at(12))).toMatchObject({ day: 1 })
    expect(phaseWeights(at(18))).toMatchObject({ golden: 1 })
    expect(phaseWeights(at(19, 45))).toMatchObject({ dusk: 1 })
    expect(phaseWeights(at(23, 30))).toMatchObject({ night: 1 })
  })

  it('always sums to 1, every minute of the day', () => {
    for (let m = 0; m < 24 * 60; m += 1) {
      expect(sum(phaseWeights(m))).toBeCloseTo(1, 10)
      expect(showing(phaseWeights(m)).length).toBeLessThanOrEqual(2)
    }
  })

  it('is half and half exactly at each handover', () => {
    for (const change of PHASE_CHANGES) {
      const w = phaseWeights(change.at)
      expect(w[change.from]).toBeCloseTo(0.5)
      expect(w[change.to]).toBeCloseTo(0.5)
    }
  })

  it('never jumps: at most a few percent per minute', () => {
    let previous = phaseWeights(0)
    for (let m = 1; m <= 24 * 60; m += 1) {
      const current = phaseWeights(m)
      for (const phase of PHASES) {
        expect(Math.abs(current[phase] - previous[phase])).toBeLessThan(0.03)
      }
      previous = current
    }
  })

  it('wraps around midnight', () => {
    expect(phaseWeights(-30)).toEqual(phaseWeights(at(23, 30)))
    expect(phaseWeights(at(24, 10))).toEqual(phaseWeights(at(0, 10)))
  })
})

describe('mixLook', () => {
  it('matches the painting as it was before, in the day', () => {
    const look = mixLook(soloWeights('day'))
    expect(look.imageBrightness).toBeCloseTo(0.78)
    expect(look.imageSaturate).toBeCloseTo(0.9)
    expect(look.stars).toBe(0)
    // Naval's cutout is invisible in the day: same light as the painting.
    expect(look.navalBrightness).toBeCloseTo(look.imageBrightness)
    expect(look.navalSaturate).toBeCloseTo(look.imageSaturate)
  })

  it('keeps Naval at least as bright as the scene, in every phase', () => {
    for (const phase of PHASES) {
      const { naval, image } = PHASE_LOOKS[phase]
      expect(naval.brightness).toBeGreaterThanOrEqual(image.brightness)
    }
  })

  it('shows the full night sky only at night', () => {
    expect(mixLook(soloWeights('night')).stars).toBe(1)
    const handover = mixLook(phaseWeights(at(20, 30)))
    expect(handover.stars).toBeGreaterThan(0.4)
    expect(handover.stars).toBeLessThan(1)
  })
})

// Every minute of the night, in order, from moonrise to moonset.
const nightMinutes = () => {
  const length = (MOON_SET - MOON_RISE + 24 * 60) % (24 * 60)
  return Array.from({ length: length + 1 }, (_, i) => MOON_RISE + i)
}

describe('moonPosition', () => {
  it('rises on the left at the horizon and sets on the right', () => {
    const rise = moonPosition(MOON_RISE)
    const set = moonPosition(MOON_SET)
    expect(rise.up && set.up).toBe(true)
    expect(rise.x).toBeCloseTo(MOON_ARC.cx - MOON_ARC.rx)
    expect(set.x).toBeCloseTo(MOON_ARC.cx + MOON_ARC.rx)
    expect(rise.y).toBeCloseTo(MOON_ARC.cy)
    expect(set.y).toBeCloseTo(MOON_ARC.cy)
  })

  it('arcs: highest in the middle of the night, over Naval', () => {
    const minutes = nightMinutes()
    const middle = moonPosition(minutes[Math.floor(minutes.length / 2)])
    expect(middle.y).toBeCloseTo(MOON_ARC.cy - MOON_ARC.ry)
    expect(middle.x).toBeCloseTo(MOON_ARC.cx)
    for (const m of minutes) expect(moonPosition(m).y).toBeGreaterThanOrEqual(middle.y - 1e-9)
  })

  it('moves steadily left to right all night: never still, never a jump', () => {
    let previous = moonPosition(MOON_RISE)
    for (const m of nightMinutes().slice(1)) {
      const current = moonPosition(m)
      const step = Math.hypot(current.x - previous.x, current.y - previous.y)
      expect(current.x).toBeGreaterThan(previous.x)
      expect(step).toBeGreaterThan(0.5)
      // Under 3px a minute: 0.2% of the painting's width.
      expect(step).toBeLessThan(3)
      previous = current
    }
  })

  it('is up through the night and the preview times, down in the day', () => {
    for (const hour of [21, 22, 0, 2, 5]) expect(moonPosition(hour * 60).up).toBe(true)
    for (const hour of [8, 12, 15, 18]) expect(moonPosition(hour * 60).up).toBe(false)
    expect(moonPosition(PHASE_PREVIEW_MINUTES.night).up).toBe(true)
  })

  it('wraps around midnight', () => {
    expect(moonPosition(24 * 60 + 90)).toEqual(moonPosition(90))
  })
})

describe('moonGlowNear', () => {
  it('dims the glow over Naval\'s head and leaves it whole in the open sky', () => {
    expect(moonGlowNear(NAVAL_HEAD)).toBeCloseTo(0.2)
    expect(moonGlowNear(moonPosition(22 * 60))).toBeGreaterThan(0.85)
    expect(moonGlowNear({ x: NAVAL_HEAD.x, y: NAVAL_HEAD.y - 400 })).toBe(1)
  })
})

describe('showerWeight', () => {
  const shower = (weights) => showerWeight(mixLook(weights))

  it('is shooting stars while the stars are out, leaves in the day', () => {
    expect(shower(soloWeights('night'))).toBe(1)
    expect(shower(soloWeights('dusk'))).toBe(1)
    expect(shower(soloWeights('dawn'))).toBe(1)
    expect(shower(soloWeights('day'))).toBe(0)
    expect(shower(soloWeights('golden'))).toBe(0)
  })

  it('hands over through a crossfade, never with both at full, never a jump', () => {
    let previous = shower(phaseWeights(0))
    let partial = 0
    for (let m = 1; m <= 24 * 60; m += 1) {
      const current = shower(phaseWeights(m))
      expect(current).toBeGreaterThanOrEqual(0)
      expect(current).toBeLessThanOrEqual(1)
      // The leaves show at 1 - current: at most one of the two is at full.
      expect(current === 1 && 1 - current === 1).toBe(false)
      expect(Math.abs(current - previous)).toBeLessThan(0.06)
      if (current > 0 && current < 1) partial += 1
      previous = current
    }
    // Both handovers (golden into dusk, dawn into day) take a while.
    expect(partial).toBeGreaterThan(20)
  })
})
