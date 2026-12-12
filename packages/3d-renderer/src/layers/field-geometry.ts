import { instancedBufferAttribute, positionLocal } from 'three/tsl'
import * as THREE from 'three/webgpu'

import {
  createBackdropMoteForm,
  type BackdropMoteForm,
  type BackdropMoteFormKey,
} from '../assets/backdrop/backdrop-motes.ts'

// One interleaved view over the mesh's existing array. Three releases the attributes from
// the first render of a geometry, so the four columns must survive every material change.
export class FieldMatrices {
  private data?: THREE.InstancedInterleavedBuffer
  private matrix?: THREE.Node<'mat4'>

  bind(attribute: THREE.InstancedBufferAttribute) {
    if (!this.matrix || this.data?.array !== attribute.array) {
      this.data = new THREE.InstancedInterleavedBuffer(attribute.array, attribute.itemSize)
      this.matrix = instancedBufferAttribute<'mat4'>(this.data, 'mat4')
    }
    return this.matrix
  }

  changed() {
    if (this.data) this.data.needsUpdate = true
  }
}

export class FieldMaterial extends THREE.MeshBasicNodeMaterial {
  constructor(private readonly matrices: FieldMatrices) {
    super()
  }

  override setupPosition(builder: THREE.NodeBuilder) {
    const mesh = builder.object
    if (!(mesh instanceof THREE.InstancedMesh)) return super.setupPosition(builder)
    // These unlit motes use only translation and uniform scale. Apply their static matrix
    // once, without a per-material set of columns or a per-frame uniform for small fields.
    const matrix = this.matrices.bind(mesh.instanceMatrix)
    positionLocal.assign(matrix.mul(positionLocal).xyz)
    return positionLocal
  }
}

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
