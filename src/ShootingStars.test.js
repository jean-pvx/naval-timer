import { describe, expect, it } from 'vitest'
import { METEORS } from './ShootingStars.jsx'
import { STARS } from './starMap.js'

describe('shooting stars', () => {
  it('is a feast: dozens of lanes, a few bright fireballs', () => {
    expect(METEORS.length).toBeGreaterThanOrEqual(40)
    const bright = METEORS.filter((m) => m.bright).length
    expect(bright).toBeGreaterThan(2)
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

  it('flies like a shower: all away from one radiant, down and across', () => {
    for (const m of METEORS) {
      // Heading down-right, away from the radiant above the top left.
      expect(m.angle).toBeGreaterThan(0)
      expect(m.angle).toBeLessThan(90)
    }
  })

  it('is lively but quick: each flight lasts about a second', () => {
    for (const m of METEORS) {
      const flight = m.cycle * 0.16
      expect(flight).toBeGreaterThan(0.5)
      expect(flight).toBeLessThan(1.4)
      expect(m.delay).toBeLessThanOrEqual(0)
    }
  })
})
