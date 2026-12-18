// @cosimosi/universe/showcase — the fixed scenes the design and demo surfaces stage the real layers
// in, at a pinned universe time.
export {
  GIST_SHAPE_STAR_MAGNIFICATION,
  SHOWCASE_ELAPSED_DAYS,
  SHOWCASE_UNIVERSE_TIME,
  ambientShowcaseScene,
  awakenShowcaseWeb,
  forgettingShowcaseScene,
  gistShapesShowcaseScene,
  gistShowcaseScene,
  moodRingShowcaseScene,
  starFormsShowcaseScene,
  type AmbientShowcaseScene,
  type ForgettingShowcaseScene,
  type GistShowcaseScene,
  type MoodRingShowcaseScene,
} from './showcase-scene.ts'
export { createAwakenRegistryStore } from './awaken-registry.ts'
export { createLatentConsumedStore } from './latent-consumed-store.ts'
export { flightGroups, flightMemories } from './flight-memories.ts'
export {
  createFlight,
  cross,
  flyTo,
  projectFlight,
  starsAt,
  stopFlight,
  tickFlight,
  RADIUS,
  SCALE,
  type SkyFlight,
  type FlightPhase,
} from './flight.ts'
