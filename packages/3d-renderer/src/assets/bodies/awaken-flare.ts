import * as THREE from 'three/webgpu'
import { dot, exp2, normalView, positionViewDirection } from 'three/tsl'

import type { VisualBodySource } from '../../asset-source.ts'
import { uniformColorNode } from '../../tsl.ts'

/** Give the awaken pool's primitive a concentrated core in its original colour. */
export function withAwakenFlareLight(primitive: VisualBodySource): VisualBodySource {
  return {
    async resolve(request) {
      const body = await primitive.resolve(request)
      if (body instanceof THREE.Mesh && body.material instanceof THREE.MeshBasicNodeMaterial) {
        const material = body.material
        const facing = dot(normalView, positionViewDirection).clamp(0, 1)
        const radius2 = facing.mul(facing).oneMinus()
        const core = exp2(radius2.mul(-15)).mul(6.4)
        const veil = exp2(radius2.mul(-4.1)).mul(0.54)
        const limb = facing.smoothstep(0.08, 0.6)
        material.colorNode = uniformColorNode(material.color).mul(core.add(veil).mul(limb))
        // Join the transparent queue so the sky and fields draw first.
        // Solid bodies still occlude light behind them through the depth test.
        material.transparent = true
        material.blending = THREE.AdditiveBlending
        material.depthWrite = false
      }
      return body
    },
  }
}
