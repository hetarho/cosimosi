import * as THREE from 'three/webgpu'

import {
  createBackdropMoteForm,
  type BackdropMoteForm,
  type BackdropMoteFormKey,
} from '../assets/backdrop/backdrop-motes.ts'

// Only StarField's unlit grain can ignore the catalogue's flat normals and UV seams.
// Keep the authored face order and index identical Float32 triples by their bits.
export function createFieldMoteForm(
  key: BackdropMoteFormKey,
  coordinateSystem: THREE.CoordinateSystem,
): BackdropMoteForm {
  const form = createBackdropMoteForm(key)
  // The renderer reports its active backend here, including fallback after initialization.
  // Sharing corners on WebGPU changed a few pinprick samples despite identical positions.
  if (key !== 'grain' || coordinateSystem !== THREE.WebGLCoordinateSystem) return form

  const source = form.geometry.getAttribute('position')
  const { array } = source
  const bits = new Uint32Array(array.buffer, array.byteOffset, array.length)
  const corners = new Map<string, number>()
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < source.count; i++) {
    const offset = i * 3
    const id = `${bits[offset]},${bits[offset + 1]},${bits[offset + 2]}`
    let index = corners.get(id)
    if (index === undefined) {
      index = positions.length / 3
      corners.set(id, index)
      positions.push(source.getX(i), source.getY(i), source.getZ(i))
    }
    indices.push(index)
  }
  form.geometry.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  return { ...form, geometry }
}
