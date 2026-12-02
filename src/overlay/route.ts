import type { Telemetry } from '../telemetry/types'
import { STANDARD, decimate, indexAt, panel, type Ctx, type Skin } from './common'

export interface Projected {
  times: Float64Array
  /** Positions scaled to 0..1 inside the map box, y down. */
  xs: Float64Array
  ys: Float64Array
  /** Route width and height in those units; the longer side is 1. */
  w: number
  h: number
}

/** Projects a track (time in s, lat, lon) onto a flat square; flat-earth is fine at road-trip scale. */
export function projectTrack(samples: { t: number; lat?: number | null; lon?: number | null }[]): Projected | undefined {
  const s = decimate(samples.filter((x) => x.lat != null && x.lon != null), 2000)
  if (s.length < 2) return undefined
  const lat0 = s.reduce((a, x) => a + x.lat!, 0) / s.length
  const k = Math.cos((lat0 * Math.PI) / 180)
  const px = s.map((x) => x.lon! * k)
  const py = s.map((x) => -x.lat!)
  const minX = Math.min(...px), maxX = Math.max(...px)
  const minY = Math.min(...py), maxY = Math.max(...py)
  const span = Math.max(maxX - minX, maxY - minY, 1e-6)
  return {
    times: Float64Array.from(s, (x) => x.t),
    xs: Float64Array.from(px, (x) => (x - minX) / span),
    ys: Float64Array.from(py, (y) => (y - minY) / span),
    w: (maxX - minX) / span,
    h: (maxY - minY) / span,
  }
}

const cache = new WeakMap<Telemetry, Projected>()

/** Projects the route once and caches it. */
export function project(route: Telemetry): Projected | undefined {
  const hit = cache.get(route)
  if (hit) return hit
  const out = projectTrack(route.samples)
  if (out) cache.set(route, out)
  return out
}

/** Panel size that fits the route's shape into at most max x max (and not too thin), padding included. */
export function routeBox(p: Projected, u: number, max = 300): { w: number; h: number } {
  const pad = 24 * u
  return { w: Math.max(max * u * p.w, 120 * u) + pad * 2, h: Math.max(max * u * p.h, 120 * u) + pad * 2 }
}

/** Where the route's points land inside a panel, and where the dot is at time t (null before the start). */
export function routeGeometry(p: Projected, x0: number, y0: number, w: number, h: number, u: number, t: number) {
  const pad = 24 * u
  const boxW = w - pad * 2
  const boxH = h - pad * 2
  const s = Math.min(boxW / Math.max(p.w, 1e-6), boxH / Math.max(p.h, 1e-6))
  const ox = x0 + pad + (boxW - p.w * s) / 2
  const oy = y0 + pad + (boxH - p.h * s) / 2
  const X = (i: number) => ox + p.xs[i] * s
  const Y = (i: number) => oy + p.ys[i] * s
  const now = indexAt(p.times, t)
  let dot: [number, number] | null = null
  if (now >= 0) {
    // Interpolate the dot between samples so it glides rather than steps.
    let dx = X(now)
    let dy = Y(now)
    if (now < p.xs.length - 1) {
      const f = (t - p.times[now]) / (p.times[now + 1] - p.times[now])
      dx += (X(now + 1) - dx) * f
      dy += (Y(now + 1) - dy) * f
    }
    dot = [dx, dy]
  }
  return { X, Y, now, dot }
}

/** Draws the whole route in the top-right corner, the driven part highlighted, with a dot for now. */
export function drawRoute(ctx: Ctx, width: number, height: number, route: Telemetry, t: number) {
  const p = project(route)
  if (!p) return
  const u = height / 1080
  const b = routeBox(p, u)
  drawRoutePanel(ctx, width - 42 * u - b.w, 42 * u, b.w, b.h, u, p, t)
}

/** Route panel with its top-left at (x0, y0); the route is fitted inside, centred. */
export function drawRoutePanel(ctx: Ctx, x0: number, y0: number, w: number, h: number, u: number, p: Projected, t: number, skin: Skin = STANDARD) {
  panel(ctx, x0, y0, w, h, 18 * u, skin)
  const { X, Y, now, dot } = routeGeometry(p, x0, y0, w, h, u, t)
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.lineWidth = 6 * u
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'
  ctx.beginPath()
  for (let i = 0; i < p.xs.length; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i))
  ctx.stroke()

  if (dot) {
    ctx.strokeStyle = skin.marker
    ctx.beginPath()
    for (let i = 0; i <= now; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(i), Y(i))
    ctx.lineTo(dot[0], dot[1])
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(dot[0], dot[1], 11 * u, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 4 * u
    ctx.strokeStyle = skin.marker
    ctx.stroke()
  }
  ctx.restore()
}
