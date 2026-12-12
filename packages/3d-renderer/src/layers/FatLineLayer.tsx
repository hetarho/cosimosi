import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three/webgpu'

import type { VisualBodyKind, VisualBodySource } from '../asset-source.ts'
import {
  FILAMENT_VERTEX_COLOR,
  FILAMENT_VERTEX_EDGE,
  FILAMENT_VERTEX_WIDTH,
  buildFilamentFrame,
  filamentPixelScale,
  filamentRasterRadius,
} from '../assets/bodies/filament-body.ts'
import { disposeBodyResources, useOwnedBodyResource } from './body-resources.ts'
import { instanceAttributeCapacity } from './instance-attributes.ts'
import type { CoordinateBufferRef } from './InstancedNodeLayer.tsx'
import {
  createInstanceFrameKey,
  recordInstanceFrame,
  resetInstanceFrame,
  sameInstanceFrame,
  createCameraRevision,
  updateCameraRevision,
} from './instance-frame-gate.ts'

const disposeMaterial = (material: THREE.Material) => material.dispose()

// Fallback axes for the billboard perpendicular when the edge is seen end-on (view ∥ edge).
const WORLD_UP = new THREE.Vector3(0, 1, 0)
const WORLD_RIGHT = new THREE.Vector3(1, 0, 0)
const POSITION_COMPONENTS_PER_EDGE = 4 * 3

export interface FatLineLayerProps {
  /** Body port (§3.4): the ribbon adopts one material from the source Mesh and builds its own geometry. */
  readonly source: VisualBodySource
  readonly bodyId: string
  readonly kind?: VisualBodyKind
  /** Flat [a0, b0, a1, b1, …] endpoint node indices (stride-3 units into the buffer). */
  readonly endpointPairs: ArrayLike<number>
  /** Active edge count — the ribbon geometry is sized to it, so no edge is ever dropped. */
  readonly count: number
  readonly positions: CoordinateBufferRef
  /** Per-edge half-width in world units (stride 1). */
  readonly widths: ArrayLike<number>
  /** Per-edge ribbon color (stride 3, rgb) — tint × brightness. */
  readonly colors: ArrayLike<number>
}

// Shared R3F layer: neuron↔neuron fat-lines as one batched, camera-facing ribbon mesh (4
// verts / 2 tris per edge). Endpoints are READ per frame from the coordinate buffer and the
// quad is billboarded toward the camera, so a stronger synapse's greater half-width always
// reads as a thicker line regardless of view. The caller supplies which node-index pairs to
// connect (only neuron slots, structurally excluding a star↔star line [I4][I6]) plus the
// per-edge width/color channels. The material comes through the asset-source port; this layer
// owns the batched geometry and releases unused source resources. raycast is a
// no-op so picking stays on the instanced nodes; frustumCulled off because bounds are never
// recomputed per frame.
export function FatLineLayer({
  source,
  bodyId,
  kind = 'shader',
  endpointPairs,
  count,
  positions,
  widths,
  colors,
}: FatLineLayerProps) {
  const [material, replaceMaterial] = useOwnedBodyResource(disposeMaterial)
  const pixelScale = material && filamentPixelScale(material)
  const filtered = Boolean(pixelScale)
  // Grow and shrink in the same powers of two as the node channels. Only the active prefix draws.
  const capacity = instanceAttributeCapacity(count)

  const geometry = useMemo(() => {
    const ribbon = new THREE.BufferGeometry()
    ribbon.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(capacity * POSITION_COMPONENTS_PER_EDGE), 3),
    )
    ribbon.setAttribute(
      FILAMENT_VERTEX_COLOR,
      new THREE.BufferAttribute(new Float32Array(capacity * 4 * 3), 3),
    )
    // The ribbon frame the body shades against (side across the width, along between the endpoints,
    // per-edge shimmer phase) — static geometry data, written once with the index buffer and never
    // touched per frame. The corner order below is the layout `buildFilamentFrame` encodes.
    const frame = buildFilamentFrame(capacity)
    const index = new Uint32Array(capacity * 6)
    for (let edge = 0; edge < capacity; edge++) {
      const base = edge * 4
      const slot = edge * 6
      index[slot] = base
      index[slot + 1] = base + 1
      index[slot + 2] = base + 2
      index[slot + 3] = base + 2
      index[slot + 4] = base + 1
      index[slot + 5] = base + 3
    }
    ribbon.setAttribute(FILAMENT_VERTEX_EDGE, new THREE.BufferAttribute(frame, 3))
    if (filtered) {
      ribbon.setAttribute(
        FILAMENT_VERTEX_WIDTH,
        new THREE.BufferAttribute(new Float32Array(capacity * 4), 1),
      )
    }
    ribbon.setIndex(new THREE.BufferAttribute(index, 1))
    ribbon.setDrawRange(0, 0)
    return ribbon
  }, [capacity, filtered])

  const [sourceError, setSourceError] = useState<unknown>(null)
  useEffect(() => {
    let cancelled = false
    Promise.resolve()
      .then(() => source.resolve({ kind, id: bodyId }))
      .then((object) => {
        if (cancelled || !(object instanceof THREE.Mesh)) {
          disposeBodyResources(object)
          return
        }
        // The ribbon supplies its own geometry without material groups. Source groups index a
        // different geometry, so an array cannot select a material for these edges.
        if (Array.isArray(object.material)) {
          disposeBodyResources(object)
          throw new Error(
            `Filament body "${bodyId}" must provide a single material for the ribbon.`,
          )
        }
        disposeBodyResources(object, object.material)
        replaceMaterial(object.material)
      })
      .catch((error: unknown) => {
        if (!cancelled) setSourceError(error)
      })
    return () => {
      cancelled = true
      replaceMaterial(null)
    }
  }, [source, bodyId, kind, replaceMaterial])

  useEffect(() => () => geometry.dispose(), [geometry])

  // Per-edge colors ride the geometry, uploaded whenever the color channel changes — not per
  // frame (the read model / universe time changes rarely). Commit colours before the next draw
  // can use its new edge count, even when that draw reuses the existing geometry.
  useLayoutEffect(() => {
    const attribute = geometry.getAttribute(FILAMENT_VERTEX_COLOR) as THREE.BufferAttribute
    const target = attribute.array as Float32Array
    const edges = Math.min(capacity, Math.floor(colors.length / 3))
    for (let edge = 0; edge < edges; edge++) {
      const r = colors[edge * 3] ?? 0
      const g = colors[edge * 3 + 1] ?? 0
      const b = colors[edge * 3 + 2] ?? 0
      const base = edge * 12
      for (let corner = 0; corner < 4; corner++) {
        target[base + corner * 3] = r
        target[base + corner * 3 + 1] = g
        target[base + corner * 3 + 2] = b
      }
    }
    attribute.needsUpdate = true
  }, [geometry, colors, capacity])

  useLayoutEffect(() => {
    const attribute = geometry.getAttribute(FILAMENT_VERTEX_WIDTH) as THREE.BufferAttribute
    if (!attribute) return
    for (let edge = 0; edge < capacity; edge++) {
      attribute.array.fill(widths[edge] ?? 0, edge * 4, edge * 4 + 4)
    }
    attribute.needsUpdate = true
  }, [geometry, widths, capacity])

  const mesh = useMemo(() => {
    if (!material) return null
    const ribbon = new THREE.Mesh(geometry, material)
    ribbon.frustumCulled = false
    ribbon.raycast = () => {}
    ribbon.visible = false
    return ribbon
  }, [geometry, material])

  const scratch = useMemo(
    () => ({
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      cam: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      view: new THREE.Vector3(),
      perp: new THREE.Vector3(),
    }),
    [],
  )

  const lastFrame = useMemo(() => createInstanceFrameKey(), [])
  const nextFrame = useMemo(() => createInstanceFrameKey(), [])
  const cameraFrame = useMemo(() => createCameraRevision(), [])
  const frameChannels = useMemo(
    () => ({ mesh, endpointPairs, widths }),
    [mesh, endpointPairs, widths],
  )
  useFrame((state) => {
    if (!mesh) return
    const buffer = positions.current
    const edges = buffer ? Math.min(count, capacity) : 0
    const attribute = geometry.getAttribute('position') as THREE.BufferAttribute
    if (edges <= 0) {
      // Hide rather than draw a 0-vertex range — a 0-count geometry trips the WebGPU backend.
      if (geometry.drawRange.count !== 0) {
        attribute.clearUpdateRanges()
        geometry.setDrawRange(0, 0)
      }
      mesh.visible = false
      resetInstanceFrame(lastFrame)
      return
    }
    const target = attribute.array as Float32Array
    state.camera.getWorldPosition(scratch.cam)
    nextFrame.buffer = buffer
    nextFrame.bufferVersion = positions.version ?? Number.NaN
    nextFrame.channels = frameChannels
    nextFrame.count = edges
    nextFrame.firstNodeIndex = 0
    // World units per physical pixel at unit distance. A resize or camera
    // zoom changes the footprint even while the camera position is fixed.
    const height = state.size.height * state.viewport.dpr
    const scale =
      pixelScale && height > 0 ? 2 / (height * state.camera.projectionMatrix.elements[5]) : 0
    nextFrame.scale = scale
    nextFrame.animationRevision = updateCameraRevision(
      cameraFrame,
      scratch.cam.x,
      scratch.cam.y,
      scratch.cam.z,
    )
    if (sameInstanceFrame(lastFrame, nextFrame)) return
    if (pixelScale) pixelScale.value = scale
    for (let edge = 0; edge < edges; edge++) {
      const aOffset = (endpointPairs[edge * 2] ?? 0) * 3
      const bOffset = (endpointPairs[edge * 2 + 1] ?? 0) * 3
      scratch.a.set(buffer![aOffset] ?? 0, buffer![aOffset + 1] ?? 0, buffer![aOffset + 2] ?? 0)
      scratch.b.set(buffer![bOffset] ?? 0, buffer![bOffset + 1] ?? 0, buffer![bOffset + 2] ?? 0)
      scratch.dir.subVectors(scratch.b, scratch.a)
      // Face the ribbon toward the camera from the edge midpoint, then offset the two ends by
      // the half-width along the screen-perpendicular (edge × view). When the view ray is nearly
      // parallel to the edge (seen end-on) that cross product is unstable — near zero yet non-
      // zero — which would flicker; fall back to a stable world-axis perpendicular so the ribbon
      // keeps its width instead of shimmering. A truly coincident edge (a == b) stays invisible.
      scratch.view.copy(scratch.cam).sub(scratch.a).addScaledVector(scratch.dir, -0.5)
      scratch.perp.crossVectors(scratch.dir, scratch.view)
      const span = scratch.dir.length()
      const distance = scratch.view.length()
      const denom = span * distance
      if (denom < 1e-9 || scratch.perp.length() / denom < 1e-2) {
        scratch.perp.crossVectors(scratch.dir, WORLD_UP)
        if (scratch.perp.length() < 1e-6) scratch.perp.crossVectors(scratch.dir, WORLD_RIGHT)
      }
      const length = scratch.perp.length()
      const width = widths[edge] ?? 0
      // Midpoint distance plus half the span bounds both endpoint distances.
      // A resolved ribbon needs no further distance calculations.
      const pad = scale > 0 && width < scale * (distance + 0.5 * span)
      const aRadius = pad
        ? filamentRasterRadius(width, scale * scratch.a.distanceTo(scratch.cam))
        : width
      if (length > 1e-6) scratch.perp.multiplyScalar(aRadius / length)
      else scratch.perp.set(0, 0, 0)
      const base = edge * POSITION_COMPONENTS_PER_EDGE
      writeVertex(target, base, scratch.a, scratch.perp, -1)
      writeVertex(target, base + 3, scratch.a, scratch.perp, 1)
      if (pad && aRadius > 0) {
        const bRadius = filamentRasterRadius(width, scale * scratch.b.distanceTo(scratch.cam))
        if (bRadius !== aRadius) scratch.perp.multiplyScalar(bRadius / aRadius)
      }
      writeVertex(target, base + 6, scratch.b, scratch.perp, -1)
      writeVertex(target, base + 9, scratch.b, scratch.perp, 1)
    }
    // Every dirty frame replaces the entire live prefix, including any unconsumed update.
    // With no spare capacity, Three's default full-buffer upload already covers exactly that.
    attribute.clearUpdateRanges()
    if (edges < capacity) attribute.addUpdateRange(0, edges * POSITION_COMPONENTS_PER_EDGE)
    attribute.needsUpdate = true
    geometry.setDrawRange(0, edges * 6)
    mesh.visible = true
    recordInstanceFrame(lastFrame, nextFrame)
  })

  if (sourceError) throw sourceError
  if (!mesh) return null
  return <primitive object={mesh} />
}

function writeVertex(
  target: Float32Array,
  offset: number,
  end: THREE.Vector3,
  perp: THREE.Vector3,
  side: number,
) {
  target[offset] = end.x + perp.x * side
  target[offset + 1] = end.y + perp.y * side
  target[offset + 2] = end.z + perp.z * side
}
