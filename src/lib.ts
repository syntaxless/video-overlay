// The Video Overlay widget module: the overlay widgets and the GoPro GPS reader, with no
// React, no app state and nothing about cars, so any app can draw the same widgets (Dragon Drive
// vendors the built file; see README "Widget module"). Each widget draws on a 2D canvas context at
// a position and scale the caller picks: `u` is 1 at 1080p. Speeds, units and labels are the
// caller's, so it fits a car, a bike, a board or a boat.

export { STANDARD, panel, roundedRect, type Ctx, type Skin, type Units } from './overlay/common'
export { drawSpeedGauge, GAUGE_BOX, MPS_TO, SPEED_LABEL, type GaugeOptions, type SpeedLook } from './overlay/speed'
export { compassPoint, drawCompassBadge, drawWeatherChip } from './overlay/info'
export { drawElevationPanel, profileGeometry, profileOf, M_TO_FT, type Profile } from './overlay/elevation'
export { drawRoutePanel, projectTrack, routeBox, routeGeometry, type Projected } from './overlay/route'
export { drawGMeter } from './overlay/gforce'
export { drawPedals, type PedalOptions } from './overlay/pedals'
export {
  RETRO,
  chamfer,
  drawRetroElevationPanel,
  drawRetroGMeter,
  drawRetroHeading,
  drawRetroPedals,
  drawRetroRoutePanel,
  drawRetroSpeedGauge,
  drawRetroWeather,
  glow,
  hudPanel,
  loadRetroFonts,
  mix,
  noGlow,
} from './overlay/retro'
export { describeWeather, type Weather } from './telemetry/openmeteo'
export { parseGpmf, type GpmfPayload, type GpsFix } from './telemetry/gpmf'
export { findGpmdSamples, readSample, type MetadataSample } from './telemetry/mp4'
export { readGoProGps, readGoProTelemetry, type GoProGps, type GoProOptions } from './telemetry/gopro'
export type { Sample, Telemetry } from './telemetry/types'

/** The video-overlay commit this file was built from. */
export const VERSION: string = __VO_COMMIT__
