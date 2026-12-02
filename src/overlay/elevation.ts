import type { Telemetry } from '../telemetry/types'
import { STANDARD, decimate, indexAt, panel, type Ctx, type Skin, type Units } from './common'

export interface Profile {
  times: Float64Array
  alts: Float64Array
  min: number
  max: number
}

/** An elevation profile of at most 600 points from samples with a time (s) and altitude (m). */
export function profileOf(samples: { t: number; alt?: number | null }[]): Profile | undefined {
  const s = decimate(samples.filter((x) => x.alt !== undefined && x.alt !== null), 600)
  if (s.length < 2) return undefined
  const alts = Float64Array.from(s, (x) => x.alt!)
  return { times: Float64Array.from(s, (x) => x.t), alts, min: Math.min(...alts), max: Math.max(...alts) }
}

const cache = new WeakMap<Telemetry, Profile>()

export function profile(route: Telemetry): Profile | undefined {
  const hit = cache.get(route)
  if (hit) return hit
  const out = profileOf(route.samples)
  if (out) cache.set(route, out)
  return out
}

export const M_TO_FT = 3.28084

/** Draws current elevation and the drive's elevation profile in the bottom-right corner. */
export function drawElevation(ctx: Ctx, width: number, height: number, route: Telemetry, alt: number | undefined, t: number, units: Units) {
  const p = profile(route)
  if (!p) return
  const u = height / 1080
  const w = 380 * u
  const h = 150 * u
  drawElevationPanel(ctx, width - 42 * u - w, height - 42 * u - h, w, h, u, p, alt, t, units)
}

/** Where the profile's graph sits inside an elevation panel; the retro look shares it. */
export function profileGeometry(p: Profile, x0: number, y0: number, w: number, h: number, u: number) {
  const pad = 20 * u
  const gx = x0 + pad
  const gw = w - pad * 2
  const gy = y0 + 68 * u
  const gh = h - 68 * u - pad
  const range = Math.max(p.max - p.min, 30)
  const mid = (p.max + p.min) / 2
  const t0 = p.times[0]
  const t1 = p.times[p.times.length - 1]
  const X = (time: number) => gx + ((time - t0) / Math.max(t1 - t0, 1e-6)) * gw
  const Y = (a: number) => gy + gh / 2 - ((a - mid) / range) * gh
  return { pad, gx, gw, gy, gh, t0, t1, X, Y }
}

/** Elevation panel with its top-left at (x0, y0). `alt` is metres now (undefined before the start), `t` the time on the profile's clock. */
export function drawElevationPanel(ctx: Ctx, x0: number, y0: number, w: number, h: number, u: number, p: Profile, alt: number | undefined, t: number, units: Units, skin: Skin = STANDARD) {
  const s = skin.size
  ctx.save()
  panel(ctx, x0, y0, w, h, 18 * u, skin)
  const G = profileGeometry(p, x0, y0, w, h, u)
  const value = alt === undefined ? '--' : Math.round(units === 'imperial' ? alt * M_TO_FT : alt).toLocaleString('en-US')
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.font = `700 ${40 * u * s}px ${skin.font}`
  ctx.fillText(value, x0 + G.pad, y0 + 52 * u)
  const valueW = ctx.measureText(value).width
  ctx.font = `600 ${20 * u * s}px ${skin.font}`
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'
  ctx.fillText(units === 'imperial' ? 'FT' : 'M', x0 + G.pad + valueW + 8 * u, y0 + 52 * u)
  ctx.textAlign = 'right'
  ctx.fillText('ELEVATION', x0 + w - G.pad, y0 + 50 * u)

  // Profile: a filled area across the panel, at least 30 m tall so flat roads stay flat.
  ctx.beginPath()
  ctx.moveTo(G.X(p.times[0]), G.gy + G.gh)
  for (let i = 0; i < p.alts.length; i++) ctx.lineTo(G.X(p.times[i]), G.Y(p.alts[i]))
  ctx.lineTo(G.X(G.t1), G.gy + G.gh)
  ctx.closePath()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
  ctx.fill()

  if (alt !== undefined && indexAt(p.times, t) >= 0) {
    const cx = G.X(Math.min(Math.max(t, G.t0), G.t1))
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
    ctx.lineWidth = 2 * u
    ctx.beginPath()
    ctx.moveTo(cx, G.gy)
    ctx.lineTo(cx, G.gy + G.gh)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, G.Y(alt), 7 * u, 0, Math.PI * 2)
    ctx.fillStyle = skin.marker
    ctx.fill()
  }
  ctx.restore()
}
