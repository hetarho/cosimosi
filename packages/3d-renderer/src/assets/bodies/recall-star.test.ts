import { createRecallStarSource } from './recall-star.ts'
import { expect, it, vi } from 'vitest'
import * as THREE from 'three/webgpu'
import { GIST_INSTANCE_DIFFUSE, GIST_INSTANCE_TINT } from './gist-star-body.ts'

it.each([true, false])(
  'compiles the recall star, white centre and curved rays (WebGL=%s)',
  (forceWebGL) => {
    const canvas = { width: 480, height: 800, style: {} } as HTMLCanvasElement
    const renderer = new THREE.WebGPURenderer({ forceWebGL, canvas })
    vi.spyOn(renderer, 'hasFeature').mockReturnValue(false)
    const source = createRecallStarSource().resolve({ kind: 'shader', id: 'recall' }) as THREE.Mesh
    const geometry = source.geometry
    geometry.setAttribute(
      GIST_INSTANCE_TINT,
      new THREE.InstancedBufferAttribute(new Float32Array([0.9, 0.4, 0.1]), 3),
    )
    geometry.setAttribute(
      GIST_INSTANCE_DIFFUSE,
      new THREE.InstancedBufferAttribute(new Float32Array([0.55]), 1),
    )
    const stars = new THREE.InstancedMesh(geometry, source.material, 1)
    const scene = new THREE.Scene()
    scene.add(stars)
    const Builder = forceWebGL ? THREE.GLSLNodeBuilder : THREE.WGSLNodeBuilder
    const builder = new Builder(stars, renderer) as THREE.NodeBuilder & {
      scene: THREE.Scene
      camera: THREE.Camera
      build(): void
      fragmentShader: string
      vertexShader: string
    }
    // WebGL2's minimum uniform block size. The compiler can pick the instance
    // path without a device or an initialized backend.
    Object.assign(builder, { getUniformBufferLimit: () => 16384 })
    builder.scene = scene
    builder.camera = new THREE.PerspectiveCamera()
    builder.build()
    expect(builder.vertexShader).toContain(GIST_INSTANCE_TINT)
    expect(builder.vertexShader).toContain(GIST_INSTANCE_DIFFUSE)
    expect(builder.fragmentShader).toContain('fwidth(')
    expect(builder.fragmentShader).toContain('cross(')
    expect(builder.fragmentShader.match(/\bexp2\(/g)?.length).toBeGreaterThanOrEqual(3)
    expect(builder.fragmentShader).not.toMatch(/\b(?:NaN|Infinity)\b/)
    stars.dispose()
    geometry.dispose()
    ;(source.material as THREE.Material).dispose()
  },
)
