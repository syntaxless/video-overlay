// "Retro HUD" theme: every widget redrawn as an 80s sci-fi heads-up display,
// with neon outlines, scanlines, segmented gauges and a heading tape.
// Widgets keep the same corners and sizes as the standard theme.

import { describeWeather, type Weather } from '../telemetry/openmeteo'
import type { Sample, Telemetry } from '../telemetry/types'
import { indexAt, type Ctx, type Units } from './common'
import { M_TO_FT, profile, profileGeometry, type Profile } from './elevation'
import { compassPoint } from './info'
import type { PedalOptions } from './pedals'
import { project, routeBox, routeGeometry, type Projected } from './route'
import type { SpeedStyle } from './speed'

/** The retro look's typefaces and colours, for apps that draw their own panels in the same style. */
export const RETRO = {
  display: 'Orbitron, "Share Tech Mono", ui-monospace, monospace',
  mono: '"Share Tech Mono", ui-monospace, Menlo, Consolas, monospace',
  cyan: '#2ef2ff',
  magenta: '#ff3df2',
  amber: '#ffc53d',
  green: '#3dff9a',
  red: '#ff3d5a',
  dim: 'rgba(46, 242, 255, 0.16)',
  panel: 'rgba(8, 4, 24, 0.62)',
}

const DISPLAY = 'Orbitron, "Share Tech Mono", ui-monospace, monospace'
const MONO = '"Share Tech Mono", ui-monospace, Menlo, Consolas, monospace'

const CYAN = '#2ef2ff'
const MAGENTA = '#ff3df2'
const AMBER = '#ffc53d'
const GREEN = '#3dff9a'
const RED = '#ff3d5a'
const DIM = 'rgba(46, 242, 255, 0.16)'
const PANEL = 'rgba(8, 4, 24, 0.62)'

/** Fonts the theme draws with. Canvas only uses a web font once it has loaded. */
export function loadRetroFonts(): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve()
  return Promise.all(['700 16px Orbitron', '900 16px Orbitron', '400 16px "Share Tech Mono"'].map((f) => document.fonts.load(f)))
}

export function glow(ctx: Ctx, color: string, blur: number) {
  ctx.shadowColor = color
  ctx.shadowBlur = blur
}

export function noGlow(ctx: Ctx) {
  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'
}

/** A box with its top-left and bottom-right corners cut off. */
export function chamfer(ctx: Ctx, x: number, y: number, w: number, h: number, c: number) {
  ctx.beginPath()
  ctx.moveTo(x + c, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y + h - c)
  ctx.lineTo(x + w - c, y + h)
  ctx.lineTo(x, y + h)
  ctx.lineTo(x, y + c)
  ctx.closePath()
}

/**
 * Dark glass panel with scanlines, a neon edge and a label tab hanging off
 * its top edge.
 */
export function hudPanel(ctx: Ctx, u: number, x: number, y: number, w: number, h: number, label?: string) {
  const c = 16 * u
  ctx.save()
  chamfer(ctx, x, y, w, h, c)
  ctx.fillStyle = PANEL
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = 'rgba(46, 242, 255, 0.06)'
  for (let yy = y; yy < y + h; yy += 4 * u) ctx.fillRect(x, yy, w, 1.5 * u)
  ctx.restore()

  glow(ctx, CYAN, 10 * u)
  ctx.strokeStyle = 'rgba(46, 242, 255, 0.75)'
  ctx.lineWidth = 2 * u
  chamfer(ctx, x, y, w, h, c)
  ctx.stroke()

  // Bright corner brackets on the two square corners.
  const k = 14 * u
  ctx.strokeStyle = CYAN
  ctx.lineWidth = 4 * u
  ctx.beginPath()
  ctx.moveTo(x + w - k, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y + k)
  ctx.moveTo(x, y + h - k)
  ctx.lineTo(x, y + h)
  ctx.lineTo(x + k, y + h)
  ctx.stroke()
  noGlow(ctx)

  if (label) {
    ctx.font = `400 ${14 * u}px ${MONO}`
    const tw = ctx.measureText(label).width
    const th = 18 * u
    const tx = x + c
    const ty = y - th
    ctx.beginPath()
    ctx.moveTo(tx, ty + th)
    ctx.lineTo(tx + th * 0.6, ty)
    ctx.lineTo(tx + tw + 24 * u, ty)
    ctx.lineTo(tx + tw + 24 * u + th * 0.6, ty + th)
    ctx.closePath()
    ctx.fillStyle = CYAN
    ctx.fill()
    ctx.fillStyle = '#08041a'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, tx + 12 * u + th * 0.3, ty + th / 2 + u)
  }
  ctx.restore()
}

/** Mixes two #rrggbb colours. */
export function mix(a: string, b: string, f: number): string {
  const p = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16)
  const ch = (i: number) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * f)
  return `rgb(${ch(1)}, ${ch(3)}, ${ch(5)})`
}

/** Side of the square speed panel at 1080p. The pedal panel matches its height. */
const SPEED_BOX = 276

const MPS_TO = { mph: 2.2369363, kmh: 3.6 }
const UNIT_LABEL = { mph: 'MPH', kmh: 'KM/H' }

/** Speed as a ring of neon segments with a sunset-gradient number, bottom-left. */
export function drawRetroSpeed(ctx: Ctx, height: number, sample: Sample | undefined, style: SpeedStyle) {
  const u = height / 1080
  const speed = sample?.speed !== undefined ? sample.speed * MPS_TO[style.unit] : undefined
  drawRetroSpeedGauge(ctx, 42 * u, height - 42 * u, u, speed, style.max, UNIT_LABEL[style.unit])
}

/** The retro speed panel (276 x 276 at 1080p) with its bottom-left at (left, bottom). Value, max and label in the caller's unit. */
export function drawRetroSpeedGauge(ctx: Ctx, left: number, bottom: number, u: number, value: number | undefined, max: number, label: string) {
  const size = SPEED_BOX * u
  const x = left
  const y = bottom - size
  const fraction = value === undefined ? 0 : Math.min(Math.max(value / max, 0), 1)
  const text = value === undefined ? '--' : Math.round(value).toString()

  ctx.save()
  hudPanel(ctx, u, x, y, size, size, 'VELOCITY')
  const cx = x + size / 2
  const cy = y + size / 2 + 4 * u
  const start = Math.PI * 0.75
  const sweep = Math.PI * 1.5

  // Fine scale ring outside the segments.
  const ro = 116 * u
  ctx.lineCap = 'butt'
  for (let v = 0; v <= max + 1e-6; v += 10) {
    const a = start + sweep * (v / max)
    const major = v % 20 === 0
    const r0 = ro - (major ? 8 : 4) * u
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
    ctx.lineTo(cx + Math.cos(a) * ro, cy + Math.sin(a) * ro)
    ctx.strokeStyle = major ? 'rgba(46, 242, 255, 0.8)' : 'rgba(46, 242, 255, 0.4)'
    ctx.lineWidth = (major ? 2.5 : 1.5) * u
    ctx.stroke()
  }

  // Segments: cyan at low speed shading to magenta, red at the top of the scale.
  const segments = 28
  const r1 = 102 * u
  const r2 = 80 * u
  const gap = 0.02
  const lit = Math.round(fraction * segments)
  for (let i = 0; i < segments; i++) {
    const a0 = start + (sweep * i) / segments + gap
    const a1 = start + (sweep * (i + 1)) / segments - gap
    ctx.beginPath()
    ctx.arc(cx, cy, r1, a0, a1)
    ctx.arc(cx, cy, r2, a1, a0, true)
    ctx.closePath()
    const p = i / (segments - 1)
    if (i < lit) {
      const color = p < 0.85 ? mix(CYAN, MAGENTA, p / 0.85) : RED
      ctx.fillStyle = color
      glow(ctx, color, 12 * u)
      ctx.fill()
      noGlow(ctx)
    } else {
      ctx.fillStyle = DIM
      ctx.fill()
    }
  }

  // Number with an 80s chrome-sunset fill.
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `900 ${70 * u}px ${DISPLAY}`
  const grad = ctx.createLinearGradient(0, cy - 40 * u, 0, cy + 24 * u)
  grad.addColorStop(0, '#fff6c2')
  grad.addColorStop(0.45, AMBER)
  grad.addColorStop(1, MAGENTA)
  glow(ctx, MAGENTA, 18 * u)
  ctx.fillStyle = grad
  ctx.fillText(text, cx, cy + 24 * u)
  noGlow(ctx)

  ctx.font = `400 ${22 * u}px ${MONO}`
  ctx.fillStyle = CYAN
  glow(ctx, CYAN, 8 * u)
  ctx.fillText(label, cx, cy + 100 * u)
  noGlow(ctx)
  ctx.restore()
}

/** RPM readout and throttle/brake as stacked LED ladders, next to the speed widget. */
export function drawRetroPedals(ctx: Ctx, height: number, sample: Sample | undefined, opts: PedalOptions) {
  const bars: { label: string; value: number | undefined; color: string; note?: string }[] = []
  if (opts.throttle) bars.push({ label: 'THR', value: sample?.throttle, color: GREEN })
  if (opts.brake) bars.push({ label: 'BRK', value: sample?.brake, color: RED, note: opts.brakeEstimated ? 'EST' : undefined })
  if (bars.length === 0 && !opts.rpm) return

  const u = height / 1080
  const barW = 34 * u
  const gap = 22 * u
  const pad = 22 * u
  const rpmH = opts.rpm ? 56 * u : 0
  // Same height as the speed panel so the two sit flush as one block.
  const panelH = SPEED_BOX * u
  const barH = panelH - rpmH - 70 * u
  const width = Math.max(bars.length * barW + (bars.length - 1) * gap + pad * 2, opts.rpm ? 160 * u : 0)
  const x = 340 * u
  const y = height - 42 * u - panelH

  ctx.save()
  hudPanel(ctx, u, x, y, width, panelH, 'DRIVE')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  if (opts.rpm) {
    ctx.font = `700 ${32 * u}px ${DISPLAY}`
    ctx.fillStyle = '#ffffff'
    glow(ctx, CYAN, 12 * u)
    ctx.fillText(sample?.rpm !== undefined ? Math.round(sample.rpm).toString() : '----', x + width / 2, y + 48 * u)
    noGlow(ctx)
    ctx.font = `400 ${16 * u}px ${MONO}`
    ctx.fillStyle = CYAN
    ctx.fillText('RPM', x + width / 2, y + 68 * u)
  }

  const segments = 12
  const segGap = 4 * u
  const segH = (barH - segGap * (segments - 1)) / segments
  const barsW = bars.length * barW + (bars.length - 1) * gap
  let bx = x + (width - barsW) / 2
  const by = y + rpmH + 22 * u
  for (const bar of bars) {
    const f = bar.value === undefined ? 0 : Math.min(Math.max(bar.value / 100, 0), 1)
    const lit = Math.round(f * segments)
    for (let i = 0; i < segments; i++) {
      const sy = by + barH - (i + 1) * segH - i * segGap
      if (i < lit) {
        ctx.fillStyle = bar.color
        glow(ctx, bar.color, 10 * u)
        ctx.fillRect(bx, sy, barW, segH)
        noGlow(ctx)
      } else {
        ctx.fillStyle = DIM
        ctx.fillRect(bx, sy, barW, segH)
      }
    }
    ctx.fillStyle = bar.color
    ctx.font = `400 ${18 * u}px ${MONO}`
    ctx.fillText(bar.label, bx + barW / 2, by + barH + 26 * u)
    if (bar.note) {
      ctx.font = `400 ${13 * u}px ${MONO}`
      ctx.fillStyle = 'rgba(46, 242, 255, 0.6)'
      ctx.fillText(bar.note, bx + barW / 2, by + barH + 43 * u)
    }
    bx += barW + gap
  }
  ctx.restore()
}

/** Heading tape like a fighter HUD, and a weather readout, along the top-left edge. */
export function drawRetroInfo(
  ctx: Ctx,
  height: number,
  heading: number | undefined,
  weather: Weather | undefined,
  units: Units,
  opts: { compass: boolean; weather: boolean },
) {
  const u = height / 1080
  let x = 42 * u
  const y = 42 * u
  const h = 84 * u
  if (opts.compass) {
    drawRetroHeading(ctx, x, y, 340 * u, h, u, heading)
    x += 340 * u + 20 * u
  }
  if (opts.weather && weather) drawRetroWeather(ctx, x, y, h, u, weather, units)
}

/** Heading tape (50 degrees either side) with its top-left at (x, y); 340 x 84 at 1080p in the app. */
export function drawRetroHeading(ctx: Ctx, x: number, y: number, w: number, h: number, u: number, heading: number | undefined) {
  ctx.save()
  {
    hudPanel(ctx, u, x, y, w, h, 'HEADING')
    const cx = x + w / 2
    if (heading !== undefined) {
      // Show 50° either side of the heading, fading towards the edges.
      const span = 50
      const pxPerDeg = (w / 2 - 22 * u) / span
      ctx.save()
      chamfer(ctx, x, y, w, h, 16 * u)
      ctx.clip()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.font = `400 ${16 * u}px ${MONO}`
      const first = Math.ceil((heading - span) / 5) * 5
      for (let d = first; d <= heading + span; d += 5) {
        const off = d - heading
        const tx = cx + off * pxPerDeg
        ctx.globalAlpha = Math.max(0, 1 - (Math.abs(off) / span) ** 2)
        const major = d % 30 === 0
        const mid = !major && d % 15 === 0
        ctx.strokeStyle = CYAN
        ctx.lineWidth = (major ? 2.5 : 1.5) * u
        ctx.beginPath()
        ctx.moveTo(tx, y + 12 * u)
        ctx.lineTo(tx, y + 12 * u + (major ? 14 : mid ? 9 : 5) * u)
        ctx.stroke()
        if (major) {
          const n = ((d % 360) + 360) % 360
          const cardinal = ['N', 'E', 'S', 'W'][n / 90]
          ctx.fillStyle = cardinal ? AMBER : CYAN
          ctx.fillText(n % 90 === 0 ? cardinal : String(n).padStart(3, '0'), tx, y + 46 * u)
        }
      }
      ctx.restore()
    }

    // Caret at the top and a boxed readout under the centre of the tape.
    ctx.fillStyle = MAGENTA
    glow(ctx, MAGENTA, 8 * u)
    ctx.beginPath()
    ctx.moveTo(cx - 7 * u, y + 4 * u)
    ctx.lineTo(cx + 7 * u, y + 4 * u)
    ctx.lineTo(cx, y + 14 * u)
    ctx.closePath()
    ctx.fill()
    const value = heading === undefined ? '---' : `${String(Math.round(((heading % 360) + 360) % 360) % 360).padStart(3, '0')} ${compassPoint(heading)}`
    ctx.font = `700 ${20 * u}px ${DISPLAY}`
    const bw = ctx.measureText(value).width + 24 * u
    const bh = 28 * u
    const bxl = cx - bw / 2
    const byt = y + h - bh - 6 * u
    ctx.fillStyle = 'rgba(8, 4, 24, 0.9)'
    ctx.fillRect(bxl, byt, bw, bh)
    ctx.strokeStyle = MAGENTA
    ctx.lineWidth = 2 * u
    ctx.strokeRect(bxl, byt, bw, bh)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(value, cx, byt + bh / 2 + u)
    noGlow(ctx)
  }
  ctx.restore()
}

/** Temperature, sky and wind readout with its top-left at (x, y). Returns its width. */
export function drawRetroWeather(ctx: Ctx, x: number, y: number, h: number, u: number, weather: Weather, units: Units): number {
  ctx.save()
  {
    const temp = units === 'imperial' ? weather.temperature * 1.8 + 32 : weather.temperature
    const wind = units === 'imperial' ? weather.windSpeed / 1.609344 : weather.windSpeed
    const main = `${Math.round(temp)}°${units === 'imperial' ? 'F' : 'C'}`
    const line1 = describeWeather(weather.code).toUpperCase()
    const line2 = `WIND ${Math.round(wind)} ${units === 'imperial' ? 'MPH' : 'KM/H'} ${compassPoint(weather.windDirection)}`
    ctx.font = `700 ${34 * u}px ${DISPLAY}`
    const mainW = ctx.measureText(main).width
    ctx.font = `400 ${20 * u}px ${MONO}`
    const detailW = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width)
    const w = 24 * u + mainW + 22 * u + detailW + 26 * u
    hudPanel(ctx, u, x, y, w, h, 'ATMOS')
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.font = `700 ${34 * u}px ${DISPLAY}`
    ctx.fillStyle = '#ffffff'
    glow(ctx, CYAN, 12 * u)
    ctx.fillText(main, x + 24 * u, y + h / 2 + 2 * u)
    noGlow(ctx)
    const dx = x + 24 * u + mainW + 22 * u
    ctx.strokeStyle = 'rgba(46, 242, 255, 0.5)'
    ctx.lineWidth = 1.5 * u
    ctx.beginPath()
    ctx.moveTo(dx - 11 * u, y + 18 * u)
    ctx.lineTo(dx - 11 * u, y + h - 18 * u)
    ctx.stroke()
    ctx.font = `400 ${20 * u}px ${MONO}`
    ctx.fillStyle = CYAN
    ctx.fillText(line1, dx, y + h / 2 - 12 * u)
    ctx.fillStyle = 'rgba(46, 242, 255, 0.7)'
    ctx.fillText(line2, dx, y + h / 2 + 14 * u)
    ctx.restore()
    return w
  }
}

/** The route on a radar grid, with a pulsing target reticle for the car, top-right. */
export function drawRetroRoute(ctx: Ctx, width: number, height: number, route: Telemetry, t: number) {
  const p = project(route)
  if (!p) return
  const u = height / 1080
  const b = routeBox(p, u)
  drawRetroRoutePanel(ctx, width - 42 * u - b.w, 42 * u, b.w, b.h, u, p, t)
}

/** Retro route panel with its top-left at (x0, y0); the route is fitted inside, centred. */
export function drawRetroRoutePanel(ctx: Ctx, x0: number, y0: number, pw: number, ph: number, u: number, p: Projected, t: number) {
  ctx.save()
  hudPanel(ctx, u, x0, y0, pw, ph, 'NAV')

  ctx.save()
  chamfer(ctx, x0, y0, pw, ph, 16 * u)
  ctx.clip()
  ctx.strokeStyle = 'rgba(46, 242, 255, 0.12)'
  ctx.lineWidth = u
  const cell = 30 * u
  ctx.beginPath()
  for (let gx = x0 + cell; gx < x0 + pw; gx += cell) {
    ctx.moveTo(gx, y0)
    ctx.lineTo(gx, y0 + ph)
  }
  for (let gy = y0 + cell; gy < y0 + ph; gy += cell) {
    ctx.moveTo(x0, gy)
    ctx.lineTo(x0 + pw, gy)
  }
  ctx.stroke()
  ctx.restore()

  const { X, Y, now, dot } = routeGeometry(p, x0, y0, pw, ph, u, t)

  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = 3 * u
  ctx.strokeStyle = 'rgba(46, 242, 255, 0.45)'
  ctx.beginPath()
  for (let i = 0; i < p.xs.length; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i))
  ctx.stroke()

  if (dot) {
    const [dx, dy] = dot
    ctx.strokeStyle = MAGENTA
    ctx.lineWidth = 4 * u
    glow(ctx, MAGENTA, 12 * u)
    ctx.beginPath()
    for (let i = 0; i <= now; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i))
    ctx.lineTo(dx, dy)
    ctx.stroke()

    // Reticle: a ring that breathes once a second, with crosshair ticks.
    const r = (12 + 3 * Math.sin(t * Math.PI * 2)) * u
    ctx.strokeStyle = AMBER
    glow(ctx, AMBER, 10 * u)
    ctx.lineWidth = 2.5 * u
    ctx.beginPath()
    ctx.arc(dx, dy, r, 0, Math.PI * 2)
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(dx + ax * (r + 3 * u), dy + ay * (r + 3 * u))
      ctx.lineTo(dx + ax * (r + 11 * u), dy + ay * (r + 11 * u))
    }
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(dx, dy, 3.5 * u, 0, Math.PI * 2)
    ctx.fill()
    noGlow(ctx)
  }
  ctx.restore()
}

/** Altitude readout over a wireframe-hatched elevation profile, bottom-right. */
export function drawRetroElevation(ctx: Ctx, width: number, height: number, route: Telemetry, alt: number | undefined, t: number, units: Units) {
  const p = profile(route)
  if (!p) return
  const u = height / 1080
  const w = 380 * u
  const h = 150 * u
  drawRetroElevationPanel(ctx, width - 42 * u - w, height - 42 * u - h, w, h, u, p, alt, t, units)
}

/** Retro elevation panel with its top-left at (x0, y0). `alt` in metres (undefined before the start). */
export function drawRetroElevationPanel(ctx: Ctx, x0: number, y0: number, w: number, h: number, u: number, p: Profile, alt: number | undefined, t: number, units: Units) {
  ctx.save()
  hudPanel(ctx, u, x0, y0, w, h, 'ALTITUDE')

  const pad = 20 * u
  const value = alt === undefined ? '----' : Math.round(units === 'imperial' ? alt * M_TO_FT : alt).toString()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `700 ${36 * u}px ${DISPLAY}`
  ctx.fillStyle = '#ffffff'
  glow(ctx, CYAN, 12 * u)
  ctx.fillText(value, x0 + pad, y0 + 52 * u)
  noGlow(ctx)
  const valueW = ctx.measureText(value).width
  ctx.font = `400 ${20 * u}px ${MONO}`
  ctx.fillStyle = CYAN
  ctx.fillText(units === 'imperial' ? 'FT' : 'M', x0 + pad + valueW + 10 * u, y0 + 52 * u)

  const { gx, gw, gy, gh, t0, t1, X, Y } = profileGeometry(p, x0, y0, w, h, u)
  const nowX = X(Math.min(Math.max(t, t0), t1))
  const started = alt !== undefined && indexAt(p.times, t) >= 0

  // Wireframe terrain: vertical hatching clipped to the profile, driven part in magenta.
  const area = () => {
    ctx.beginPath()
    ctx.moveTo(gx, gy + gh)
    for (let i = 0; i < p.alts.length; i++) ctx.lineTo(X(p.times[i]), Y(p.alts[i]))
    ctx.lineTo(gx + gw, gy + gh)
    ctx.closePath()
  }
  ctx.save()
  area()
  ctx.clip()
  ctx.lineWidth = 1.5 * u
  for (let hx = gx; hx <= gx + gw; hx += 6 * u) {
    ctx.strokeStyle = started && hx <= nowX ? 'rgba(255, 61, 242, 0.55)' : 'rgba(46, 242, 255, 0.35)'
    ctx.beginPath()
    ctx.moveTo(hx, gy)
    ctx.lineTo(hx, gy + gh)
    ctx.stroke()
  }
  ctx.restore()

  ctx.strokeStyle = CYAN
  ctx.lineWidth = 2 * u
  ctx.lineJoin = 'round'
  glow(ctx, CYAN, 8 * u)
  ctx.beginPath()
  for (let i = 0; i < p.alts.length; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(p.times[i]), Y(p.alts[i]))
  ctx.stroke()
  noGlow(ctx)
  ctx.strokeStyle = 'rgba(46, 242, 255, 0.5)'
  ctx.beginPath()
  ctx.moveTo(gx, gy + gh)
  ctx.lineTo(gx + gw, gy + gh)
  ctx.stroke()

  if (started) {
    const my = Y(alt!)
    ctx.strokeStyle = AMBER
    ctx.lineWidth = 2 * u
    ctx.setLineDash([4 * u, 4 * u])
    ctx.beginPath()
    ctx.moveTo(nowX, gy)
    ctx.lineTo(nowX, gy + gh)
    ctx.stroke()
    ctx.setLineDash([])
    const d = 7 * u
    ctx.fillStyle = AMBER
    glow(ctx, AMBER, 10 * u)
    ctx.beginPath()
    ctx.moveTo(nowX, my - d)
    ctx.lineTo(nowX + d, my)
    ctx.lineTo(nowX, my + d)
    ctx.lineTo(nowX - d, my)
    ctx.closePath()
    ctx.fill()
    noGlow(ctx)
  }
  ctx.restore()
}

/**
 * Retro g-force meter: a target with a reticle at the current g (x right,
 * y forward, in g; 1.2 g reaches the outer ring), top-left at (x, y).
 */
export function drawRetroGMeter(ctx: Ctx, x: number, y: number, size: number, u: number, gx: number, gy: number) {
  ctx.save()
  hudPanel(ctx, u, x, y, size, size, 'G-FORCE')
  const cx = x + size / 2
  const cy = y + size / 2 - 8 * u
  const R = 78 * u
  ctx.strokeStyle = 'rgba(46, 242, 255, 0.35)'
  ctx.lineWidth = 1.5 * u
  for (const r of [0.5, 1]) {
    ctx.beginPath()
    ctx.arc(cx, cy, R * r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(cx - R, cy)
  ctx.lineTo(cx + R, cy)
  ctx.moveTo(cx, cy - R)
  ctx.lineTo(cx, cy + R)
  ctx.stroke()
  const gm = Math.hypot(gx, gy)
  const cl = Math.min(1, 1.2 / Math.max(gm, 1e-6))
  const px = cx + (gx * cl * R) / 1.2
  const py = cy - (gy * cl * R) / 1.2
  ctx.strokeStyle = AMBER
  glow(ctx, AMBER, 10 * u)
  ctx.lineWidth = 2.5 * u
  ctx.beginPath()
  ctx.arc(px, py, 10 * u, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(px, py, 3.5 * u, 0, Math.PI * 2)
  ctx.fill()
  noGlow(ctx)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `700 ${24 * u}px ${DISPLAY}`
  ctx.fillStyle = '#ffffff'
  glow(ctx, CYAN, 10 * u)
  ctx.fillText(gm.toFixed(2) + ' G', cx, y + size - 14 * u)
  noGlow(ctx)
  ctx.restore()
}
