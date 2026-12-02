export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'
export const PANEL = 'rgba(10, 12, 16, 0.55)'
export const ACCENT = '#ffb020'

export type Units = 'imperial' | 'metric'

/**
 * Colours and typeface of the standard look. Apps that use these widgets
 * (Dragon Drive) pass their own so the widgets match the rest of the app.
 */
export interface Skin {
  font: string
  /** Multiplies every text size; a narrow typeface reads better a little larger. */
  size: number
  /** Fill behind each widget. */
  panel: string
  /** The speed ring, needle, unit and bar. */
  fill: string
  /** The driven part of the route, the dot on it and the dot on the elevation profile. */
  marker: string
}

export const STANDARD: Skin = { font: FONT, size: 1, panel: PANEL, fill: '#3b9cff', marker: ACCENT }

/** Adds a rounded rectangle to the current path. Falls back to arcs where roundRect is missing (Safari before 16). */
export function roundedRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r)
    return
  }
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function panel(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, skin: Skin = STANDARD) {
  ctx.fillStyle = skin.panel
  ctx.beginPath()
  roundedRect(ctx, x, y, w, h, r)
  ctx.fill()
}

/** Finds the last index with samples[i].t <= t. */
export function indexAt(times: Float64Array, t: number): number {
  let lo = 0
  let hi = times.length - 1
  if (hi < 0 || t < times[0]) return -1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t) lo = mid
    else hi = mid
  }
  return times[hi] <= t ? hi : lo
}

/** Keeps at most `max` evenly spaced items, always including the last. */
export function decimate<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items
  const step = (items.length - 1) / (max - 1)
  return Array.from({ length: max }, (_, i) => items[Math.round(i * step)])
}
