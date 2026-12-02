// A fake 2D canvas context that records every call and property set, so widget drawing can be
// checked in Node (which has no canvas) and compared across refactors.
export function recorder() {
  const log: string[] = []
  let font = '10px sans-serif'
  const fmt = (v: unknown) => (typeof v === 'number' ? (Math.round(v * 1000) / 1000).toString() : JSON.stringify(v))
  const target: Record<string, unknown> = {}
  const ctx = new Proxy(target, {
    get(_t, k: string) {
      if (k === 'font') return font
      if (k === 'measureText')
        return (s: string) => {
          const px = Number(/([\d.]+)px/.exec(font)?.[1] ?? 10)
          return { width: s.length * px * 0.55 }
        }
      if (k === 'createLinearGradient' || k === 'createRadialGradient')
        return (...a: unknown[]) => {
          log.push(`${k}(${a.map(fmt).join(',')})`)
          return { addColorStop: (...b: unknown[]) => log.push(`stop(${b.map(fmt).join(',')})`) }
        }
      if (k in target) return target[k]
      return (...a: unknown[]) => {
        log.push(`${k}(${a.map((x) => (Array.isArray(x) ? `[${x.map(fmt)}]` : fmt(x))).join(',')})`)
      }
    },
    set(_t, k: string, v) {
      if (k === 'font') font = v
      else target[k] = v
      log.push(`${k}=${fmt(v)}`)
      return true
    },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, log }
}
