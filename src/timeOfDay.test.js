import { describe, expect, it } from 'vitest'
import { PHASES, PHASE_CHANGES, mixLook, phaseWeights, soloWeights } from './timeOfDay.js'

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
  })

  it('shows the full night sky only at night', () => {
    expect(mixLook(soloWeights('night')).stars).toBe(1)
    const handover = mixLook(phaseWeights(at(20, 30)))
    expect(handover.stars).toBeGreaterThan(0.4)
    expect(handover.stars).toBeLessThan(1)
  })
})
