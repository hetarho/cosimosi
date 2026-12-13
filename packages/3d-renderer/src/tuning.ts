import { VALUES } from '@cosimosi/config'

/**
 * The one place the renderer reads the app's `rendering` tuning.
 *
 * Every other module imports `RENDERING` from here, so the package has a single product edge to cut
 * when it is lifted out. It is the very `VALUES.rendering` object, only narrowed to the keys this
 * package reads: nothing is copied, renamed or defaulted, and a key added here must be read
 * somewhere in the package.
 */
type RenderingKey =
  | 'activeSkin'
  | 'adaptiveDprDownFps'
  | 'adaptiveDprMaxFlipflops'
  | 'adaptiveDprStep'
  | 'adaptiveDprUpFps'
  | 'adaptiveDprWindowSeconds'
  | 'emotionSkyExposure'
  | 'emotionSkyHeadroom'
  | 'emotionSkyOpacity'
  | 'latentStarSegments'
  | 'latentStarSegmentsMobile'
  | 'maxPixelRatio'
  | 'starBrightnessMax'
  | 'starBrightnessMin'
  | 'starFieldCount'
  | 'starFieldCountMobile'
  | 'starFieldMoteDetail'
  | 'starFieldRadius'
  | 'starFieldRadiusMobile'
  | 'toneMapping'
  | 'toneMappingExposure'

export const RENDERING: Pick<typeof VALUES.rendering, RenderingKey> = VALUES.rendering
