import { Image, Platform } from 'react-native'
import { Texture } from 'three/webgpu'
import painting from './flight-sky.webp'

export async function loadGalaxyTexture() {
  const { uri } = Image.resolveAssetSource(painting)
  // Metro serves URLs during development. Packaged Android drawables
  // resolve to a resource name, read through the native blob URI handler.
  const source =
    Platform.OS === 'android' && !uri.includes(':')
      ? 'android.resource://com.cosimosimobile/drawable/' + uri
      : uri
  const response = await fetch(source)
  const bitmap = await createImageBitmap(await response.blob())
  // The native bitmap decoder leaves orientation to the GPU texture upload.
  const texture = new Texture(bitmap)
  texture.needsUpdate = true
  texture.addEventListener('dispose', () => bitmap.close())
  return texture
}
