import { findGpmdSamples, readSample } from './mp4'
import { parseGpmf } from './gpmf'
import type { Sample, Telemetry } from './types'

export interface GoProGps {
  /** Camera name, such as "HERO11 Black", when the file says. */
  model?: string
  /** UTC time of video time 0, in epoch seconds, when the camera had a GPS fix. */
  startTime?: number
  /** Locked GPS fixes on video time (seconds). Empty when the camera never got a fix. */
  samples: Sample[]
}

export interface GoProOptions {
  /** Drops fixes whose dilution of precision is above this (GoPro suggests under 5 for a good fix). */
  maxDop?: number
}

/**
 * Reads the GPS embedded in a GoPro video. Readings inside each metadata sample
 * are spread evenly across that sample's duration. Returns undefined when the
 * file has no GoPro metadata track; throws when it is not an MP4 at all.
 */
export async function readGoProGps(file: Blob, opts: GoProOptions = {}): Promise<GoProGps | undefined> {
  const meta = await findGpmdSamples(file)
  if (meta.length === 0) return undefined
  const samples: Sample[] = []
  let startTime: number | undefined
  let model: string | undefined
  for (const m of meta) {
    const payload = parseGpmf(await readSample(file, m))
    model ??= payload.model
    const { gps, gpsTime } = payload
    if (startTime === undefined && gpsTime !== undefined && gps.length > 0) startTime = gpsTime - m.time
    gps.forEach((fix, i) => {
      if (opts.maxDop !== undefined && fix.dop !== undefined && fix.dop > opts.maxDop) return
      samples.push({ t: m.time + (m.duration * i) / gps.length, lat: fix.lat, lon: fix.lon, alt: fix.alt, speed: fix.speed })
    })
  }
  return { model, startTime, samples }
}

/**
 * Reads GPS telemetry embedded in a GoPro video.
 * Returns undefined when the file has no GoPro metadata track or no GPS lock.
 */
export async function readGoProTelemetry(file: Blob, opts: GoProOptions = {}): Promise<Telemetry | undefined> {
  const got = await readGoProGps(file, opts)
  if (!got || got.samples.length === 0) return undefined
  return { source: 'GoPro GPS', samples: got.samples, startTime: got.startTime }
}
