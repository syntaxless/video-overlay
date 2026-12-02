import { STANDARD, panel, type Ctx, type Skin } from './common'

/**
 * G-force meter: two rings and a dot at the current g (x right, y forward, in g;
 * 1.2 g reaches the outer ring), top-left at (x, y), `size` square.
 */
export function drawGMeter(ctx: Ctx, x: number, y: number, size: number, u: number, gx: number, gy: number, skin: Skin = STANDARD) {
  const R = 88 * u
  const cx = x + size / 2
  const cy = y + size / 2
  ctx.save()
  panel(ctx, x, y, size, size, 22 * u, skin)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'
  ctx.lineWidth = 2 * u
  for (const r of [0.5, 1]) {
    ctx.beginPath()
    ctx.arc(cx, cy, (R * r) / 1.2, 0, Math.PI * 2)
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
  ctx.fillStyle = '#ff7a45'
  ctx.beginPath()
  ctx.arc(cx + (gx * cl * R) / 1.2, cy - (gy * cl * R) / 1.2, 13 * u, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 ${30 * u * skin.size}px ${skin.font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(gm.toFixed(2) + ' g', cx, cy + R + 8 * u)
  ctx.restore()
}
