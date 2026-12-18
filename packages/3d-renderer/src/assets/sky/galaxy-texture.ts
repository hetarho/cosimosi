import { TextureLoader } from 'three/webgpu'

export function loadGalaxyTexture() {
  return new TextureLoader().loadAsync(new URL('./flight-sky.webp', import.meta.url).href)
}
