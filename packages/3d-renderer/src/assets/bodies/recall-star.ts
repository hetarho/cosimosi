import { float, normalView, positionViewDirection, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'
import type { VisualBodySource } from '../../asset-source.ts'
import { attributeFloatNode, attributeVec3Node } from '../../tsl.ts'
import { GIST_INSTANCE_DIFFUSE, GIST_INSTANCE_TINT } from './gist-star-body.ts'

// The memory galaxy has its own light, independent of the exterior's crystal
// material and the catalogue's gist ornaments. A coloured, concave four-ray
// silhouette surrounds a white point and a second, much fainter pair of rays.
export function createRecallStarSource(): VisualBodySource {
  return {
    resolve() {
      const mat = new THREE.MeshBasicNodeMaterial()
      const tint = attributeVec3Node(GIST_INSTANCE_TINT)
      const softness = attributeFloatNode(GIST_INSTANCE_DIFFUSE).clamp(0, 1)
      const view = positionViewDirection
      const right = vec3(view.z, 0, view.x.negate()).normalize()
      const u = normalView.dot(right)
      const v = normalView.dot(view.cross(right))
      const x = u.abs(),
        y = v.abs()
      const r2 = u.mul(u).add(v.mul(v))
      const r = r2.sqrt()
      const pixel = u.fwidth().max(v.fwidth()).clamp(0.004, 0.16)
      const edge = x.mul(1.48).sqrt().add(y.mul(1.1).sqrt())
      const cut = edge.sub(1).div(pixel.mul(1.6).add(0.038)).smoothstep(-1, 1).oneMinus()
      const spine = x.min(y).div(pixel.mul(0.42).add(0.009)).negate().exp2()
      const glint = x.sub(y).abs().div(pixel.add(0.009)).negate().sub(r.mul(7.5)).exp2()
      const light = cut.mul(float(1.4).sub(r)).add(spine.mul(1.25)).add(glint.mul(0.85))
      const heart = r2.div(pixel.mul(pixel).add(0.006)).negate().exp2()
      const atmosphere = r.mul(softness.mul(3).sub(9)).exp2()
      mat.colorNode = tint
        .mul(light.add(atmosphere.mul(1.2)))
        .add(vec3(1, 0.97, 0.92).mul(heart.mul(2.2).add(cut.mul(spine).mul(0.52))))
      mat.opacityNode = r.smoothstep(0.6, 0.995).oneMinus()
      mat.transparent = true
      mat.blending = THREE.AdditiveBlending
      mat.depthWrite = false
      return new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mat)
    },
  }
}
