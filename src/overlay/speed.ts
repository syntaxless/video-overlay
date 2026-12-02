import type { Sample } from '../telemetry/types'
import { ACCENT, STANDARD, roundedRect as roundRect, type Ctx, type Skin } from './common'

export type { Ctx }

export type SpeedUnit = 'mph' | 'kmh'

/** How the speed widget looks. `bar` is a big number over a bar (Dragon Drive's default); the app offers the other three. */
export type SpeedLook = 'arc' | 'dial' | 'digital' | 'bar'

export const SPEED_LOOKS: { key: SpeedLook; label: string }[] = [
  { key: 'arc', label: 'Ring' },
  { key: 'dial', label: 'Needle' },
  { key: 'digital', label: 'Digital' },
]

export interface SpeedStyle {
  unit: SpeedUnit
  /** Top of the dial, in the chosen unit. */
  max: number
  look: SpeedLook
}

/** What the gauge shows, in whatever unit the caller chose (mph, km/h, knots...). */
export interface GaugeOptions {
  look: SpeedLook
  /** Top of the scale, in the same unit as the value. */
  max: number
  /** Unit text, such as "MPH". */
  label: string
}

export const MPS_TO: Record<SpeedUnit, number> = { mph: 2.2369363, kmh: 3.6 }
export const SPEED_LABEL: Record<SpeedUnit, string> = { mph: 'MPH', kmh: 'KM/H' }

const START = Math.PI * 0.75
const SWEEP = Math.PI * 1.5

// Every look sits in the same bottom-left box so it never runs into the pedal bars.
const MARGIN = 42
/** Side of the box the ring, needle and digital looks fill, at 1080p. */
export const GAUGE_BOX = 276

/**
 * Draws the speed widget in the bottom-left corner. Sizes are relative to the
 * frame height so it looks the same at 1080p and 4K.
 */
export function drawSpeed(ctx: Ctx, height: number, sample: Sample | undefined, style: SpeedStyle) {
  const u = height / 1080
  const speed = sample?.speed !== undefined ? sample.speed * MPS_TO[style.unit] : undefined
  drawSpeedGauge(ctx, MARGIN * u, height - MARGIN * u, u, speed, { look: style.look, max: style.max, label: SPEED_LABEL[style.unit] })
}

/**
 * Draws a speed gauge whose bottom-left corner is at (left, bottom). `u` is the
 * scale (1 at 1080p). Returns the width it used.
 */
export function drawSpeedGauge(ctx: Ctx, left: number, bottom: number, u: number, value: number | undefined, opts: GaugeOptions, skin: Skin = STANDARD): number {
  const fraction = value === undefined ? 0 : Math.min(Math.max(value / opts.max, 0), 1)
  const text = value === undefined ? '--' : Math.round(value).toString()
  ctx.save()
  let width = GAUGE_BOX * u
  if (opts.look === 'dial') drawDial(ctx, u, left, bottom, text, fraction, opts, skin)
  else if (opts.look === 'digital') drawDigital(ctx, u, left, bottom, text, fraction, opts, skin)
  else if (opts.look === 'bar') width = drawBar(ctx, u, left, bottom, text, fraction, opts, skin)
  else drawArc(ctx, u, left, bottom, text, fraction, opts, skin)
  ctx.restore()
  return width
}

/** A glowing ring that fills with speed, with the number in the middle. */
function drawArc(ctx: Ctx, u: number, left: number, bottom: number, text: string, fraction: number, opts: GaugeOptions, skin: Skin) {
  const r = 120 * u
  const cx = left + 18 * u + r
  const cy = bottom - 18 * u - r
  const s = skin.size

  ctx.beginPath()
  ctx.arc(cx, cy, r + 18 * u, 0, Math.PI * 2)
  ctx.fillStyle = skin.panel
  ctx.fill()

  ctx.lineCap = 'round'
  ctx.lineWidth = 14 * u
  ctx.beginPath()
  ctx.arc(cx, cy, r, START, START + SWEEP)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  ctx.stroke()

  if (fraction > 0) {
    ctx.beginPath()
    ctx.arc(cx, cy, r, START, START + SWEEP * fraction)
    ctx.strokeStyle = skin.fill
    ctx.stroke()
  }

  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `700 ${84 * u * s}px ${skin.font}`
  ctx.fillText(text, cx, cy + 22 * u * s)
  ctx.font = `600 ${24 * u * s}px ${skin.font}`
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'
  ctx.fillText(opts.label, cx, cy + 62 * u * s)
}

/** A classic analogue speedometer with numbered ticks and a needle. */
function drawDial(ctx: Ctx, u: number, left: number, bottom: number, text: string, fraction: number, opts: GaugeOptions, skin: Skin) {
  const r = 128 * u
  const cx = left + (GAUGE_BOX / 2) * u
  const cy = bottom - (GAUGE_BOX / 2) * u
  const s = skin.size
  const angle = (f: number) => START + SWEEP * f

  ctx.beginPath()
  ctx.arc(cx, cy, r + 10 * u, 0, Math.PI * 2)
  ctx.fillStyle = skin.panel
  ctx.fill()
  ctx.lineWidth = 3 * u
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.stroke()

  // Ticks: a numbered one every `major`, a short one halfway between.
  const major = opts.max <= 160 ? 20 : 40
  const minor = major / 2
  ctx.lineCap = 'butt'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${20 * u * s}px ${skin.font}`
  for (let v = 0; v <= opts.max + 1e-6; v += minor) {
    const a = angle(v / opts.max)
    const isMajor = Math.abs(v / major - Math.round(v / major)) < 1e-6
    const outer = r - 6 * u
    const inner = outer - (isMajor ? 18 : 9) * u
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer)
    ctx.lineWidth = (isMajor ? 4 : 2) * u
    ctx.strokeStyle = isMajor ? '#ffffff' : 'rgba(255, 255, 255, 0.55)'
    ctx.stroke()
    if (isMajor) {
      const lr = r - 42 * u
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.fillText(String(v), cx + Math.cos(a) * lr, cy + Math.sin(a) * lr)
    }
  }

  // Small readout in the gap at the bottom of the dial.
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 ${40 * u * s}px ${skin.font}`
  ctx.fillText(text, cx, cy + 82 * u)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
  ctx.font = `600 ${16 * u * s}px ${skin.font}`
  ctx.fillText(opts.label, cx, cy + 104 * u)

  // Needle and hub.
  const a = angle(fraction)
  const tip = r - 14 * u
  const tail = 18 * u
  const half = 5 * u
  const nx = Math.cos(a)
  const ny = Math.sin(a)
  ctx.beginPath()
  ctx.moveTo(cx + nx * tip, cy + ny * tip)
  ctx.lineTo(cx - ny * half - nx * tail, cy + nx * half - ny * tail)
  ctx.lineTo(cx + ny * half - nx * tail, cy - nx * half - ny * tail)
  ctx.closePath()
  ctx.fillStyle = skin.fill
  ctx.fill()
  ctx.beginPath()
  ctx.arc(cx, cy, 11 * u, 0, Math.PI * 2)
  ctx.fillStyle = '#1b1e24'
  ctx.fill()
  ctx.lineWidth = 3 * u
  ctx.strokeStyle = skin.fill
  ctx.stroke()
}

/** A big number on a panel with a segmented bar underneath, like a dash display. */
function drawDigital(ctx: Ctx, u: number, left: number, bottom: number, text: string, fraction: number, opts: GaugeOptions, skin: Skin) {
  const w = GAUGE_BOX * u
  const h = 156 * u
  const x = left
  const y = bottom - h
  const pad = 22 * u
  const s = skin.size

  ctx.fillStyle = skin.panel
  ctx.beginPath()
  roundRect(ctx, x, y, w, h, 16 * u)
  ctx.fill()

  // Number right-aligned so the digits don't jump around as speed changes.
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'right'
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 ${96 * u * s}px ${skin.font}`
  const numRight = x + w - 92 * u
  ctx.fillText(text, numRight, y + 102 * u)
  ctx.textAlign = 'left'
  ctx.fillStyle = skin.fill
  ctx.font = `700 ${24 * u * s}px ${skin.font}`
  ctx.fillText(opts.label, numRight + 12 * u, y + 102 * u)

  // Segment bar: green, then amber, then red near the top of the scale.
  const segments = 20
  const gap = 4 * u
  const barY = y + h - pad - 14 * u
  const segW = (w - pad * 2 - gap * (segments - 1)) / segments
  const lit = Math.round(fraction * segments)
  for (let i = 0; i < segments; i++) {
    const p = i / segments
    ctx.fillStyle = i < lit ? (p < 0.6 ? '#3ddc84' : p < 0.85 ? ACCENT : '#ff4d3d') : 'rgba(255, 255, 255, 0.14)'
    ctx.fillRect(x + pad + i * (segW + gap), barY, segW, 14 * u)
  }
}

/** A big number with a thin bar under it that fills towards `max` (such as the trip's top speed). Returns its width. */
function drawBar(ctx: Ctx, u: number, left: number, bottom: number, text: string, fraction: number, opts: GaugeOptions, skin: Skin): number {
  const s = skin.size
  const big = `700 ${130 * u * s}px ${skin.font}`
  const small = `600 ${36 * u * s}px ${skin.font}`
  ctx.font = big
  const wide = ctx.measureText('188').width
  ctx.font = small
  const w = Math.max(330 * u, wide + ctx.measureText(opts.label).width + 70 * u)
  const h = 200 * u
  ctx.fillStyle = skin.panel
  ctx.beginPath()
  roundRect(ctx, left, bottom - h, w, h, 22 * u)
  ctx.fill()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ffffff'
  ctx.font = big
  ctx.fillText(text, left + 26 * u, bottom - 44 * u)
  const tw = ctx.measureText(text).width
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
  ctx.font = small
  ctx.fillText(opts.label, left + 34 * u + tw, bottom - 44 * u)

  const bw = w - 52 * u
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)'
  ctx.fillRect(left + 26 * u, bottom - 30 * u, bw, 10 * u)
  ctx.fillStyle = skin.fill
  ctx.fillRect(left + 26 * u, bottom - 30 * u, bw * fraction, 10 * u)
  return w
}
