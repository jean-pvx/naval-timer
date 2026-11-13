import { describe, expect, it } from 'vitest'
import { CLEARANCE, FLIGHT, METEORS, apart, pathGap } from './ShootingStars.jsx'
import { STARS } from './starMap.js'

describe('shooting stars', () => {
  it('is a gentle rain: about three dozen lanes, a few bright fireballs', () => {
    expect(METEORS.length).toBeLessThanOrEqual(40)
    const bright = METEORS.filter((m) => m.bright).length
    expect(bright).toBeGreaterThan(0)
    expect(bright).toBeLessThan(METEORS.length / 3)
  })

  it('crosses open sky mid-flight: each streak passes through a star of the night sky', () => {
    for (const m of METEORS) {
      const rad = (m.angle * Math.PI) / 180
      const mid = { x: m.x + Math.cos(rad) * m.travel * 0.55, y: m.y + Math.sin(rad) * m.travel * 0.55 }
      const onStar = STARS.some(([x, y]) => Math.hypot(x - mid.x, y - mid.y) < 1)
      expect(onStar).toBe(true)
    }
  })

  it('falls in mixed directions: always downward, both left and right', () => {
    for (const m of METEORS) {
      expect(m.angle).toBeGreaterThan(0)
      expect(m.angle).toBeLessThan(180)
    }
    expect(METEORS.some((m) => m.angle < 90)).toBe(true)
    expect(METEORS.some((m) => m.angle > 90)).toBe(true)
  })

  it('is unhurried: each flight lasts a bit over a second', () => {
    expect(FLIGHT).toBeGreaterThan(1)
    expect(FLIGHT).toBeLessThan(1.4)
    for (const m of METEORS) expect(m.delay).toBeLessThanOrEqual(0)
  })

  it('lets several fly at once, but never two crossing or close', () => {
    let together = 0
    for (let i = 0; i < METEORS.length; i++) {
      for (let j = i + 1; j < METEORS.length; j++) {
        if (apart(METEORS[i].start, METEORS[j].start) < FLIGHT) {
          together++
          expect(pathGap(METEORS[i], METEORS[j])).toBeGreaterThanOrEqual(CLEARANCE)
        }
      }
    }
    expect(together).toBeGreaterThan(5)
  })
})
