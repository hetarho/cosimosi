import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useStore, useThree, type RootStore } from '@react-three/fiber'
import {
  dot,
  mix,
  modelViewMatrix,
  normalGeometry,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  uniform,
  varying,
  vec2,
  vec4,
} from 'three/tsl'
import * as THREE from 'three/webgpu'

import { VALUES } from '@cosimosi/config'

import {
  DEFAULT_BACKDROP_FIELD,
  backdropMoteCount,
  resolveBackdropField,
} from '../assets/backdrop/backdrop-fields.ts'
import { backdropBrightness, backdropTint } from '../assets/backdrop/backdrop-life.ts'
import {
  DEFAULT_BACKDROP_MOTE,
  JACK_HALF_LENGTH,
  JACK_HALF_WIDTH,
  MOTE_RADIUS,
  resolveBackdropMote,
} from '../assets/backdrop/backdrop-motes.ts'
import { scatterBackdrop } from '../assets/backdrop/backdrop-scatter.ts'
import { createFieldMoteForm, FieldMaterial, FieldMatrices } from './field-geometry.ts'
import { REDUCED_MOTION_FROZEN_TIME } from './reduced-motion.ts'

export interface StarFieldProps {
  /** Which particle: what it is drawn as, and what colour it is. A decoration choice, not a domain
   *  fact — so it is a plain key, and an unknown or retired one resolves to the undecorated mote
   *  rather than blanking the sky. */
  readonly mote?: string
  /** Which space: where the motes sit, how many, and how they twinkle. Resolved the same way. */
  readonly field?: string
  /** Number of background motes BEFORE the field's density; defaults to the web density. */
  readonly count?: number
  /** Outer shell radius — the field fills the volume out to here. Bound by the backdrop nesting
   *  invariant (camera zoom-out limit < this < sky sphere < far plane), not by taste. */
  readonly radius?: number
  /** Freeze the field's motion to a static frame. */
  readonly reducedMotion?: boolean
}

/**
 * The two platform backdrop densities, straight from `rendering.star_field_*`. A scene takes one of
 * these whole rather than a loose count, so a surface can never end up wearing the web's instance
 * count with the mobile radius (the two are read together by the nesting invariant).
 */
export const STAR_FIELD_PROFILE = {
  web: { count: VALUES.rendering.starFieldCount, radius: VALUES.rendering.starFieldRadius },
  mobile: {
    count: VALUES.rendering.starFieldCountMobile,
    radius: VALUES.rendering.starFieldRadiusMobile,
  },
} as const satisfies Record<string, { readonly count: number; readonly radius: number }>

export type StarFieldProfile = (typeof STAR_FIELD_PROFILE)[keyof typeof STAR_FIELD_PROFILE]

// A resolved pinprick has a small core and a broader shoulder inside its existing icosahedron.
// Project its body-space offset onto the plane facing the eye: the flat triangle normals cannot
// describe a round point. Subpixel motes keep their full twinkle at every covered sample.
function pinprickProfile() {
  const offset = varying(modelViewMatrix.mul(vec4(positionGeometry.div(MOTE_RADIUS), 0)).xyz)
  const projected = offset.sub(positionViewDirection.mul(dot(offset, positionViewDirection)))
  const dx = projected.dFdx()
  const dy = projected.dFdy()

  // At the screen corners, perspective stretches the same offset along one axis. The two
  // derivatives span a pixel in the projected plane. The smaller eigenvalue of their Gram
  // matrix lets us measure a round screen-space radius inside the shorter side of the image.
  const xx = dot(dx, dx)
  const yy = dot(dy, dy)
  const xy = dot(dx, dy)
  const trace = xx.add(yy)
  const difference = xx.sub(yy)
  const spread = difference.mul(difference).add(xy.mul(xy).mul(4)).sqrt()
  const minor = trace.sub(spread).mul(0.5).max(1e-8)
  const x = dot(projected, dx)
  const y = dot(projected, dy)
  const distanceSquared = dot(projected, projected)
  const radiusSquared = distanceSquared
    .mul(trace)
    .sub(x.mul(x).add(y.mul(y)))
    .div(minor)
    .max(0)

  // Convolve the Gaussian core with a pixel's variance (1/12). For exp2(-15 r²) the
  // broadening coefficient is about 2 × 15 × ln(2) / 12. Lower the peak in proportion.
  const pixelSpanSquared = xx.max(yy)
  const filter = pixelSpanSquared.mul(1.75).add(1).reciprocal()
  const resolved = radiusSquared.mul(filter).mul(-15).exp2().mul(filter).mul(5.75)

  // Below about five pixels across, keep the original core. Retain the shoulder and
  // minimum light at every size so the opaque boundary stays legible against bright gas.
  const shoulder = distanceSquared.oneMinus().clamp(0, 1)
  const core = mix(resolved, shoulder.pow(17).mul(1.82), pixelSpanSquared.smoothstep(0.04, 0.19))
  const profile = core.add(shoulder.pow(3).mul(0.72)).add(0.38)
  return mix(profile, 1, pixelSpanSquared.smoothstep(0.08, 0.62))
}

function diffractionProfile() {
  // On the XY, YZ and ZX planes the long axis is X, Y and Z respectively. Project before
  // instancing so all four sizes share the same signed coordinates, from -1 to 1 on each axis.
  const normal = normalGeometry.abs()
  const arm = varying(
    vec2(
      dot(positionGeometry, normal.zxy).div(JACK_HALF_LENGTH),
      dot(positionGeometry, normal.yzx).div(JACK_HALF_WIDTH),
    ),
  )

  // Divide the pixel footprint's area by its width to measure length along the ray itself.
  // Otherwise the shear of a nearly edge-on quad can make a long ray look subpixel.
  const dx = arm.dFdx()
  const dy = arm.dFdy()
  const area = dx.x.mul(dy.y).sub(dx.y.mul(dy.x)).abs()
  const widthSquared = dx.y.mul(dx.y).add(dy.y.mul(dy.y))
  const aspect = area.div(widthSquared.max(1e-8))
  const lengthSquared = area.mul(aspect)

  // The narrow core broadens over a pixel. The longer ray narrows as it approaches its tip.
  const along = arm.x.mul(arm.x)
  const across = arm.y.mul(arm.y)
  const end = along.oneMinus().clamp(0, 1)
  const edge = across.oneMinus().clamp(0, 1)
  const core = along.mul(70).add(lengthSquared.mul(8)).add(1).reciprocal()
  const ray = along.mul(4.5).add(1).reciprocal().mul(1.6)
  const light = core.mul(core).mul(6).add(ray).mul(end).mul(end)
  const side = edge.mul(edge).div(across.mul(along.mul(34).add(4)).add(1))

  // When the sides cannot be resolved, scale by projected width relative to a face-on ray.
  // Once the length also falls below a pixel, keep the full original twinkle at every sample.
  const coverage = aspect.mul(JACK_HALF_LENGTH / JACK_HALF_WIDTH).min(1)
  const profile = light.mul(mix(side, coverage, widthSquared.smoothstep(0.09, 1.6)))
  return mix(profile, 1, lengthSquared.smoothstep(0.055, 0.42))
}

// The cleanup lives as long as the shader. Capture just its slot, so the first
// render's material and instance array can be collected when capacity changes.
function releaseCurrent(slot: RefObject<FieldMaterial | null>) {
  return () => {
    slot.current?.dispose()
    slot.current = null
  }
}

// Three drops a pipeline when its final material goes away. Let the matching replacement
// claim it first. Any interruption must also retire the predecessor without waiting for a frame.
function retireAfterDraw(
  mesh: THREE.InstancedMesh | null,
  material: FieldMaterial,
  store: RootStore,
) {
  const { gl, frameloop } = store.getState()
  // The native canvas shim has no DOM declarations.
  const canvas: { isConnected?: boolean; ownerDocument?: EventTarget & { hidden: boolean } } =
    gl.domElement
  const page = canvas.ownerDocument
  if (
    !mesh?.visible ||
    !mesh.parent?.visible ||
    frameloop !== 'always' ||
    !canvas.isConnected ||
    !page ||
    page.hidden
  ) {
    material.dispose()
    return
  }

  let pending: FieldMaterial | null = material
  const original = mesh.onAfterRender
  const unsubscribe = store.subscribe((state) => {
    if (state.frameloop !== 'always') release()
  })
  const release = () => {
    if (!pending) return
    const old = pending
    pending = null
    mesh.onAfterRender = original
    mesh.removeEventListener('removed', release)
    page.removeEventListener('visibilitychange', release)
    unsubscribe()
    old.dispose()
  }
  mesh.onAfterRender = release
  mesh.addEventListener('removed', release)
  page.addEventListener('visibilitychange', release)
  return release
}

// Shared R3F layer: the decorative field behind everything — the universe backdrop every emotion sky
// wears. It carries no domain data at all, so what it looks like is free: a mote (form · colour) is
// poured into a field (place · density · twinkle) at a chosen size, and the whole thing is rebuilt
// from those three. Unlit on purpose — these read as light points, not as objects the scene lights.
//
// The shell reaches past the camera's zoom-out limit so the field still wraps the view from the
// farthest framing instead of shrinking into a clump at screen centre.
export function StarField({
  mote = DEFAULT_BACKDROP_MOTE,
  field = DEFAULT_BACKDROP_FIELD,
  count = STAR_FIELD_PROFILE.web.count,
  radius = STAR_FIELD_PROFILE.web.radius,
  reducedMotion = false,
}: StarFieldProps) {
  const ref = useRef<THREE.InstancedMesh | null>(null)
  const activeMote = resolveBackdropMote(mote)
  const activeField = resolveBackdropField(field)
  const moteCount = backdropMoteCount(activeField, count)
  const coordinateSystem = useThree(({ gl }) => gl.coordinateSystem)
  // Three releases instanced attributes with the geometry that first rendered them.
  // Retire both together when a different capacity or an empty field replaces the mesh.
  const form = useMemo(
    () => ({
      ...createFieldMoteForm(activeMote.form, coordinateSystem),
      count: moteCount,
      matrices: new FieldMatrices(),
    }),
    [activeMote.form, coordinateSystem, moteCount],
  )
  const time = useMemo(() => uniform(0), [])
  const shader = useMemo(
    () => ({
      mote: activeMote,
      life: activeField.life,
      rate: activeField.twinkleRate,
      depth: activeField.twinkleDepth,
      radius,
    }),
    [activeField.life, activeField.twinkleDepth, activeField.twinkleRate, activeMote, radius],
  )
  const material = useMemo(() => {
    const mat = new FieldMaterial(form.matrices)
    // `positionLocal` carries the instance transform, so this IS the mote's world position; over the
    // shell radius it lands inside the unit ball, which is the space both graphs read place in.
    const inputs = { time, place: positionLocal.div(shader.radius) }
    const light = backdropTint(shader.mote.tone, inputs).mul(
      backdropBrightness(shader.life, inputs, {
        rate: shader.rate,
        depth: shader.depth,
      }),
    )
    mat.colorNode = light
    if (shader.mote.key === 'pinprick') mat.colorNode = light.mul(pinprickProfile())
    if (shader.mote.key === 'diffraction') mat.colorNode = light.mul(diffractionProfile())
    if (form.doubleSided) mat.side = THREE.DoubleSide
    if (form.additive) {
      // A hollow or flat mote only reads as LIGHT if the ones behind it show through, and at this
      // size sorting them would cost more than the field itself. Depth is still tested, so the
      // universe's own bodies stay in front of the backdrop.
      mat.transparent = true
      mat.blending = THREE.AdditiveBlending
      mat.depthWrite = false
    }
    return mat
  }, [form, shader, time])

  const placed = useMemo(
    () => scatterBackdrop(activeField.scatter, { count: moteCount, radius }),
    [activeField.scatter, moteCount, radius],
  )

  // Rotation belongs to the resolved field. A replacement form inherits the same angle.
  const drift = useRef({ field: activeField.key, yaw: 0 })
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh || drift.current.field !== activeField.key) {
      drift.current = { field: activeField.key, yaw: 0 }
    }
    if (!mesh) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < moteCount; i++) {
      dummy.position.set(
        placed.positions[i * 3] ?? 0,
        placed.positions[i * 3 + 1] ?? 0,
        placed.positions[i * 3 + 2] ?? 0,
      )
      dummy.scale.setScalar(placed.scales[i] ?? 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.count = moteCount
    mesh.instanceMatrix.needsUpdate = true
    form.matrices.changed()
    mesh.rotation.y = drift.current.yaw
    mesh.visible = true
  }, [activeField.key, placed, moteCount, form])

  // A new tone replaces only the material, leaving the geometry and its matrices intact.
  useEffect(() => () => form.geometry.dispose(), [form])

  // A new shader or unmount ends the lifetime immediately. Only a new capacity
  // under the same shader can carry a live program across the geometry change.
  const store = useStore()
  const current = useRef<FieldMaterial | null>(null)
  useEffect(() => releaseCurrent(current), [shader, coordinateSystem])
  useEffect(() => {
    if (coordinateSystem !== THREE.WebGLCoordinateSystem) return () => material.dispose()
    const previous = current.current
    current.current = material
    if (previous) return retireAfterDraw(ref.current, previous, store)
  }, [material, store, coordinateSystem])

  const frozen = useRef(false)
  useFrame((_, delta) => {
    if (reducedMotion) {
      if (!frozen.current) {
        time.value = REDUCED_MOTION_FROZEN_TIME
        frozen.current = true
      }
      return
    }
    frozen.current = false
    if (ref.current) {
      drift.current.yaw += delta * activeField.spin
      ref.current.rotation.y = drift.current.yaw
    }
    time.value += delta
  })

  // An emptied field is a row in the field catalogue, not an error state. Mounting a zero-instance
  // mesh for it would leave a draw call and a material behind for nothing.
  if (moteCount === 0) return null

  return (
    <instancedMesh
      ref={ref}
      args={[form.geometry, undefined, form.count]}
      material={material}
      visible={false}
      frustumCulled={false}
    />
  )
}
