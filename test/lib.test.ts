import { describe, expect, test } from 'vitest'
import * as lib from '../src/lib'
import { recorder } from './recorder'

const track = Array.from({ length: 120 }, (_, i) => ({ t: i / 2, lat: 46 + i * 1e-4, lon: 7 + Math.sin(i / 9) * 1e-3, alt: 500 + 20 * Math.sin(i / 10) }))
const DD = { font: '"Barlow Condensed", sans-serif', size: 1.15, panel: 'rgba(10,14,13,.55)', fill: '#0a84ff', marker: '#0a84ff' }

describe('widget module', () => {
  test('every speed look draws at the given corner in the given skin and reports its width', () => {
    for (const look of ['arc', 'dial', 'digital', 'bar'] as const) {
      const { ctx, log } = recorder()
      const w = lib.drawSpeedGauge(ctx, 36, 1044, 1, 42, { look, max: 120, label: 'KNOTS' }, DD)
      expect(w).toBeGreaterThanOrEqual(276)
      expect(log.some((l) => l.includes('Barlow Condensed'))).toBe(true)
      expect(log.some((l) => l.startsWith('fillText("KNOTS"'))).toBe(true)
      expect(log.some((l) => l.includes('"#0a84ff"'))).toBe(true)
      expect(log.filter((l) => l === 'save()').length).toBe(log.filter((l) => l === 'restore()').length)
    }
  })

  test('route and elevation panels follow the time given', () => {
    const p = lib.projectTrack(track)!
    expect(lib.routeGeometry(p, 0, 0, 260, 260, 1, -1).dot).toBeNull()
    const mid = lib.routeGeometry(p, 0, 0, 260, 260, 1, 30.25).dot!
    expect(mid[0]).toBeGreaterThan(24)
    expect(mid[0]).toBeLessThan(236)
    const prof = lib.profileOf(track)!
    expect(prof.times.length).toBe(120)
    for (const draw of [
      (c: lib.Ctx) => lib.drawRoutePanel(c, 10, 10, 260, 260, 1, p, 30, DD),
      (c: lib.Ctx) => lib.drawRetroRoutePanel(c, 10, 10, 260, 260, 1, p, 30),
      (c: lib.Ctx) => lib.drawElevationPanel(c, 10, 10, 380, 150, 1, prof, 510, 30, 'imperial', DD),
      (c: lib.Ctx) => lib.drawRetroElevationPanel(c, 10, 10, 380, 150, 1, prof, 510, 30, 'metric'),
    ]) {
      const { ctx, log } = recorder()
      draw(ctx)
      expect(log.length).toBeGreaterThan(20)
    }
  })

  test('compass, g-force and retro panels draw', () => {
    const calls: [string, (c: lib.Ctx) => unknown][] = [
      ['NE', (c) => lib.drawCompassBadge(c, 36, 150, 1, 44, DD)],
      ['0.50 g', (c) => lib.drawGMeter(c, 1600, 800, 220, 1, 0.3, 0.4, DD)],
      ['0.50 G', (c) => lib.drawRetroGMeter(c, 1600, 800, 220, 1, 0.3, 0.4)],
      ['044 NE', (c) => lib.drawRetroHeading(c, 36, 54, 340, 84, 1, 44)],
      ['42', (c) => lib.drawRetroSpeedGauge(c, 36, 1044, 1, 42, 120, 'MPH')],
      ['RUN', (c) => lib.hudPanel(c, 1, 100, 100, 200, 80, 'RUN')],
    ]
    for (const [text, draw] of calls) {
      const { ctx, log } = recorder()
      draw(ctx)
      expect(log.some((l) => l.startsWith(`fillText(${JSON.stringify(text)}`))).toBe(true)
    }
  })

  test('falls back to arcs where the canvas has no roundRect (Safari 15)', () => {
    const { ctx, log } = recorder()
    const noRound = new Proxy(ctx, { get: (t, k) => (k === 'roundRect' ? undefined : Reflect.get(t, k)) })
    lib.drawSpeedGauge(noRound, 36, 1044, 1, 42, { look: 'digital', max: 120, label: 'MPH' })
    expect(log.some((l) => l.startsWith('arcTo('))).toBe(true)
    expect(log.some((l) => l.startsWith('roundRect('))).toBe(false)
  })

  test('says which commit it was built from', () => {
    expect(typeof lib.VERSION).toBe('string')
  })
})
