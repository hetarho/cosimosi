// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { PerspectiveCamera, Quaternion, Vector3, type Camera } from 'three/webgpu'

import { NavigationRig, type NavigationPose, type PinnedView } from './NavigationRig.tsx'
import { createPinnedOffset, readPinnedOffset } from './pinned-pose.ts'
import type { RestFloatConfig } from './rest-float.ts'
import { applyTrackballFeel } from './trackball-feel.ts'

// The real controls attach pointer listeners and run their own math. What is under test is the rig's
// own half — the pinned envelope and the return — so both families are plain records here, and the
// camera is a real one so the geometry is real.
const orbits = vi.hoisted<Record<string, unknown>[]>(() => [])
const trackballs = vi.hoisted<{ enabled: boolean; update(): void }[]>(() => [])
// The pose the controls last read in update() — the camera the rig steps from, without the float.
// `nudge` lets a test play a control that moves the camera inside one step, `creep` and `turn`
// inside every one; `real` hands update() to a real control on the same camera.
const seen = {
  position: new Vector3(),
  quaternion: new Quaternion(),
  nudge: null as Vector3 | null,
  creep: null as Vector3 | null,
  turn: null as Quaternion | null,
  real: null as { update(): unknown } | null,
  /** Where the controls left the camera — the un-floated pose after the step. */
  wrote: new Vector3(),
}
function readByControls() {
  seen.position.copy(camera.position)
  seen.quaternion.copy(camera.quaternion)
  if (seen.nudge) {
    camera.position.add(seen.nudge)
    seen.nudge = null
  }
  if (seen.creep) camera.position.add(seen.creep)
  if (seen.turn) camera.quaternion.premultiply(seen.turn)
  seen.real?.update()
  seen.wrote.copy(camera.position)
}
// The `start` / `end` announcements both control families make around a gesture.
const { Gestures } = vi.hoisted(() => {
  class Gestures {
    readonly listeners = new Map<string, Set<() => void>>()
    addEventListener(type: string, listener: () => void) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set())
      this.listeners.get(type)!.add(listener)
    }
    removeEventListener(type: string, listener: () => void) {
      this.listeners.get(type)?.delete(listener)
    }
    announce(type: 'start' | 'end') {
      for (const listener of this.listeners.get(type) ?? []) listener()
    }
  }
  return { Gestures }
})

vi.mock('three/addons/controls/OrbitControls.js', () => ({
  OrbitControls: class extends Gestures {
    enabled = true
    target = new Vector3()
    minDistance = 0
    maxDistance = 0
    enablePan = true
    enableDamping = false
    dampingFactor = 0
    rotateSpeed = 0
    minPolarAngle = 0
    maxPolarAngle = Math.PI
    update = vi.fn(readByControls)
    dispose = vi.fn()
    constructor() {
      super()
      orbits.push(this as unknown as Record<string, unknown>)
    }
  },
}))

// `realTrackball.on` makes the next rig build a real TrackballControls on its element instead.
const realTrackball = vi.hoisted(() => ({ on: false }))
vi.mock('three/addons/controls/TrackballControls.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three/addons/controls/TrackballControls.js')>()
  return {
    TrackballControls: class extends Gestures {
      enabled = true
      target = new Vector3()
      minDistance = 0
      maxDistance = 0
      staticMoving = true
      dynamicDampingFactor = 0
      zoomSpeed = 0
      rotateSpeed = 0
      panSpeed = 0
      handleResize = vi.fn()
      update = vi.fn(readByControls)
      dispose = vi.fn()
      constructor(object: Camera, element: HTMLElement) {
        super()
        if (realTrackball.on) {
          const real = new actual.TrackballControls(object, element)
          trackballs.push(real)
          return real as never
        }
        trackballs.push(this)
      }
    },
  }
})

let camera = new PerspectiveCamera()
// One canvas element per test, so the rig's effect keeps its controls across rerenders and a test
// can dispatch pointer events on what the controls are attached to.
let element = document.createElement('div')
let gl = { domElement: element }
let frame: ((state: unknown, delta: number) => void) | null = null

vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (state: Record<string, unknown>) => unknown) => selector({ camera, gl }),
  useFrame: (callback: (state: unknown, delta: number) => void) => {
    frame = callback
  },
}))

const TILT_UP = (20 * Math.PI) / 180
const TILT_DOWN = (10 * Math.PI) / 180
const OPENING_ELEVATION = (12 * Math.PI) / 180
const RIG = {
  minDistance: 8,
  maxDistance: 420,
  framingDistance: 40,
  glideLambda: { focusing: 4, flying: 2.2 },
  arriveEpsilon: 0.35,
  arriveTimeoutSeconds: 6,
  pinnedTiltUp: TILT_UP,
  pinnedTiltDown: TILT_DOWN,
  pinnedOpeningElevation: OPENING_ELEVATION,
  pinnedReturnLambda: 2.6,
  pinnedRotateSpeed: 0.7,
  pinnedDampingFactor: 0.12,
}

const IDLE = { mode: 'idle' as const, target: null, targetId: null }

function run(seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) frame?.(null, 1 / 60)
}

/** Where the camera stands relative to a point, in the pinned view's own terms. */
function offsetFrom(center: readonly [number, number, number]) {
  const dx = camera.position.x - center[0]
  const dy = camera.position.y - center[1]
  const dz = camera.position.z - center[2]
  const flat = Math.hypot(dx, dy)
  return {
    azimuth: Math.atan2(dy, dx),
    elevation: Math.atan2(dz, flat),
    radius: Math.hypot(flat, dz),
  }
}

/** A pointer event as the controls and the rig read it; `up` and `cancel` bubble to the document. */
function pointer(
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  pointerId: number,
  { touch = false, pen = false, primary = pointerId === 1, x = 400, y = 300 } = {},
) {
  const event = new Event(type, { bubbles: true })
  Object.assign(event, {
    pointerId,
    pointerType: touch ? 'touch' : pen ? 'pen' : 'mouse',
    isPrimary: primary,
    button: 0,
    pageX: x,
    pageY: y,
    clientX: x,
    clientY: y,
  })
  element.dispatchEvent(event)
}

beforeEach(() => {
  orbits.length = 0
  trackballs.length = 0
  frame = null
  camera = new PerspectiveCamera()
  element.remove()
  // Attached, so a release dispatched on it bubbles to the document as in a page.
  element = document.body.appendChild(document.createElement('div'))
  // jsdom has no pointer capture; the real controls call it on the first pointer down.
  Object.assign(element, { setPointerCapture() {}, releasePointerCapture() {} })
  gl = { domElement: element }
  realTrackball.on = false
  seen.nudge = null
  seen.creep = null
  seen.turn = null
  seen.real = null
})

describe('NavigationRig — arrival', () => {
  const freeRig = {
    ...RIG,
    pinned: false,
    getPinnedView: (): PinnedView => ({ center: [0, 0, 0], held: false }),
  }

  it.each(['focusing', 'flying'] as const)(
    'releases controls after another %s command to the same star between frames',
    (mode) => {
      camera.position.set(0, 0, RIG.framingDistance + RIG.arriveEpsilon / 2)
      const command: NavigationPose = { mode, targetId: 'star', target: [0, 0, 0] }
      let pose = command
      const arrived = vi.fn(() => {
        pose = IDLE
      })
      render(<NavigationRig getPose={() => pose} onArrived={arrived} {...freeRig} />)

      frame?.(null, 1 / 60)
      expect(arrived).toHaveBeenCalledOnce()
      expect(pose).toBe(IDLE)
      expect(trackballs[0]?.enabled).toBe(false)

      // The actor passed through idle, but no idle frame ran before the next command.
      pose = command
      frame?.(null, 1 / 60)
      expect(arrived).toHaveBeenCalledTimes(2)
      expect(pose).toBe(IDLE)
      frame?.(null, 1 / 60)
      expect(trackballs[0]?.enabled).toBe(true)
      expect(trackballs[0]?.update).toHaveBeenCalledOnce()
    },
  )

  it('sends arrival only once while the actor stays in the same settled glide', () => {
    camera.position.set(0, 0, RIG.framingDistance)
    const pose: NavigationPose = { mode: 'focusing', targetId: 'star', target: [0, 0, 0] }
    const arrived = vi.fn()
    render(<NavigationRig getPose={() => pose} onArrived={arrived} {...freeRig} />)

    run(RIG.arriveTimeoutSeconds + 1)
    expect(arrived).toHaveBeenCalledOnce()
    expect(trackballs[0]?.enabled).toBe(false)
  })
})

describe('NavigationRig — pinned', () => {
  it('wears the flat envelope: z is the orbit axis, no pan, tilt clamped both ways', () => {
    render(
      <NavigationRig
        getPose={() => IDLE}
        getPinnedView={() => ({ center: [0, 0, 0], held: false })}
        pinned
        {...RIG}
      />,
    )

    expect(camera.up.toArray()).toEqual([0, 0, 1])
    expect(orbits).toHaveLength(1)
    expect(orbits[0]).toMatchObject({
      enablePan: false,
      enableDamping: true,
      minDistance: 8,
      maxDistance: 420,
      minPolarAngle: Math.PI / 2 - TILT_UP,
      maxPolarAngle: Math.PI / 2 + TILT_DOWN,
    })
  })

  it('opens flat rather than swinging there, since the scene hands it a camera looking straight down', () => {
    // Straight overhead — 90° off the flat, the view the pinned mode exists to refuse.
    camera.position.set(0, 0, 150)
    render(
      <NavigationRig
        getPose={() => IDLE}
        getPinnedView={() => ({ center: [0, 0, 0], held: false })}
        pinned
        {...RIG}
      />,
    )

    frame?.(null, 1 / 60)

    const opened = offsetFrom([0, 0, 0])
    // Seated at its own opening rise, not merely legal: clamping the overhead camera would seat the
    // view against the top of the allowance with nothing left to rise into, and dead level would
    // hide the lens's depth. The seated rise leaves tilt to spend in both directions.
    expect(opened.elevation).toBeCloseTo(OPENING_ELEVATION, 6)
    // The distance the scene chose is kept; only the angle off the flat was out of bounds.
    expect(opened.radius).toBeCloseTo(150, 6)
    expect(orbits[0]?.enabled).toBe(true)
  })

  it('gives the tilt an allowance each way, more of it above the flat than below', () => {
    camera.position.set(150, 0, 0)
    render(
      <NavigationRig
        getPose={() => IDLE}
        getPinnedView={() => ({ center: [0, 0, 0], held: false })}
        pinned
        {...RIG}
      />,
    )
    run(1)

    // The clamp the controls hold opens further above the flat than below it — the rise is the view
    // the depth between the bands reads from.
    const orbit = orbits[0] as unknown as { minPolarAngle: number; maxPolarAngle: number }
    expect(Math.PI / 2 - orbit.minPolarAngle).toBeCloseTo(TILT_UP, 10)
    expect(orbit.maxPolarAngle - Math.PI / 2).toBeCloseTo(TILT_DOWN, 10)

    // And the rig's own envelope agrees with it — a camera dragged below the flat is kept where the
    // dip allows, not pushed back up to level.
    camera.position.set(150 * Math.cos(-TILT_DOWN), 0, 150 * Math.sin(-TILT_DOWN))
    run(2)

    expect(offsetFrom([0, 0, 0]).elevation).toBeCloseTo(-TILT_DOWN, 3)

    // Past the dip, the envelope pulls the camera back to the limit rather than letting it under.
    camera.position.set(150 * Math.cos(-TILT_UP), 0, 150 * Math.sin(-TILT_UP))
    run(3)

    expect(offsetFrom([0, 0, 0]).elevation).toBeGreaterThan(-TILT_UP)
  })

  it('eases into the flat when a viewer switches modes, rather than snapping the camera level', () => {
    camera.position.set(0, 0, 150)
    const props = {
      getPose: () => IDLE,
      getPinnedView: () => ({ center: [0, 0, 0] as [number, number, number], held: false }),
      ...RIG,
    }
    const { rerender } = render(<NavigationRig {...props} pinned={false} />)
    run(1)

    rerender(<NavigationRig {...props} pinned />)
    frame?.(null, 1 / 60)

    // One frame in it is on its way, not there: a snap would be the whole complaint the ease exists
    // to answer.
    expect(offsetFrom([0, 0, 0]).elevation).toBeGreaterThan(TILT_UP)

    run(4)

    const settled = offsetFrom([0, 0, 0])
    // Down to the tilt limit, give or take the angle the arrival shell spans at this distance: the
    // ease hands over once it is inside that shell, and the real OrbitControls holds the exact clamp
    // from there (this fake's update() does nothing, so the last fraction of a degree stays put).
    expect(settled.elevation).toBeLessThanOrEqual(TILT_UP + RIG.arriveEpsilon / settled.radius)
    expect(settled.radius).toBeCloseTo(150, 0)
    // Landed = the controls have the camera again.
    expect(orbits[0]?.enabled).toBe(true)
  })

  it('returns to the pose the viewer chose once the star that took the frame lets go', () => {
    camera.position.set(-120, 40, 10)
    const view: { current: PinnedView } = { current: { center: [0, 0, 0], held: false } }
    render(
      <NavigationRig getPose={() => IDLE} getPinnedView={() => view.current} pinned {...RIG} />,
    )
    run(4)
    const home = offsetFrom([0, 0, 0])

    // A star takes the frame — a click glides to it, and its panel holds the camera there.
    const star: [number, number, number] = [60, -80, 4]
    camera.position.set(star[0] + 30, star[1] + 12, star[2] + 20)
    view.current = { center: star, held: true }
    run(4)

    const held = offsetFrom(star)
    // Held, the camera orbits the STAR — flat, like everything else in this mode.
    expect(held.elevation).toBeLessThanOrEqual(TILT_UP + 1e-3)
    expect(camera.position.distanceTo(new Vector3(...star))).toBeLessThan(120)

    // The panel closes: the selection is cleared, and the middle of the stars is the centre again.
    view.current = { center: [0, 0, 0], held: false }
    run(6)

    const returned = offsetFrom([0, 0, 0])
    expect(returned.azimuth).toBeCloseTo(home.azimuth, 2)
    expect(returned.elevation).toBeCloseTo(home.elevation, 2)
    expect(returned.radius).toBeCloseTo(home.radius, 0)
  })

  it('keeps the chosen zoom through a retargeted glide when the panel closes before arrival', () => {
    let pose: NavigationPose = IDLE
    let homeCenter: [number, number, number] = [0, 0, 0]
    const arrived = vi.fn(() => {
      // The panel already closed. The first idle frame will see the live home centre immediately.
      pose = IDLE
    })
    camera.position.set(-72, 50, 16)
    const view = render(
      <NavigationRig
        pinned
        getPose={() => pose}
        getPinnedView={() => ({ center: pose.target ?? homeCenter, held: pose.target !== null })}
        onArrived={arrived}
        {...RIG}
      />,
    )
    run(1)
    camera.position.set(-135, 64, 24)
    camera.lookAt(0, 0, 0)
    run(0.25)
    const chosenOffset = camera.position.clone()

    pose = { mode: 'focusing', targetId: 'first', target: [25, 60, 4] }
    run(0.1)
    pose = { mode: 'focusing', targetId: 'second', target: [63, -35, -2] }
    homeCenter = [6, -8, 3]
    for (let i = 0; i < 360 && !arrived.mock.calls.length; i++) frame?.(null, 1 / 60)
    expect(arrived).toHaveBeenCalledOnce()

    const beforeReturn = camera.position.clone()
    const goal = chosenOffset.add(new Vector3(...homeCenter))
    frame?.(null, 1 / 240)
    expect(camera.position.distanceTo(beforeReturn)).toBeLessThan(
      beforeReturn.distanceTo(goal) / 10,
    )
    run(8)
    expect(camera.position.distanceTo(goal)).toBeLessThan(RIG.arriveEpsilon * 2)
    expect(orbits[0]?.enabled).toBe(true)
    expect(arrived).toHaveBeenCalledOnce()
    view.unmount()
    expect(orbits[0]?.dispose).toHaveBeenCalledOnce()
  })

  it('holds the free tumble unchanged when the universe is not pinned', () => {
    camera.position.set(0, 0, 150)
    const before = camera.position.clone()
    render(
      <NavigationRig
        getPose={() => IDLE}
        getPinnedView={() => ({ center: [0, 0, 0], held: false })}
        pinned={false}
        {...RIG}
      />,
    )

    run(2)

    // No envelope, no return: the trackball owns the camera and this rig only calls update().
    expect(orbits).toHaveLength(0)
    expect(camera.position.distanceTo(before)).toBe(0)
  })
})

describe('NavigationRig — rest float', () => {
  // UNIVERSE_CAMERA_RIG.restFloat; restated so this package stays free of the universe one.
  const FLOAT: RestFloatConfig = {
    floatAfter: 0.6,
    fadeIn: 1.6,
    fadeOut: 0.3,
    periods: [7.3, 9.7],
    maxAngle: 0.006,
    amplitude: 1.2,
    stillRate: 6e-5,
  }
  const START = new Vector3(-120, 40, 30)
  const CENTER: [number, number, number] = [0, 0, 0]
  const ENVELOPE = {
    maxTiltUp: TILT_UP,
    maxTiltDown: TILT_DOWN,
    minDistance: RIG.minDistance,
    maxDistance: RIG.maxDistance,
  }
  const holds = [
    ['free', false],
    ['pinned', true],
  ] as const

  interface Scene {
    pose: NavigationPose
    view: PinnedView
    readonly arrived: Mock<() => void>
  }

  function mount(pinned: boolean, props: { float?: boolean; reducedMotion?: boolean } = {}) {
    camera.position.copy(START)
    camera.lookAt(0, 0, 0)
    const scene: Scene = {
      pose: IDLE,
      view: { center: CENTER, held: false },
      arrived: vi.fn(() => {
        scene.pose = IDLE
      }),
    }
    const element = (suspended: boolean, reducedMotion = props.reducedMotion) => (
      <NavigationRig
        getPose={() => scene.pose}
        getPinnedView={() =>
          scene.pose.target ? { center: scene.pose.target, held: true } : scene.view
        }
        onArrived={scene.arrived}
        pinned={pinned}
        suspended={suspended}
        restFloat={props.float === false ? undefined : FLOAT}
        reducedMotion={reducedMotion}
        {...RIG}
      />
    )
    const view = render(element(false))
    return {
      scene,
      suspend: (on: boolean) => view.rerender(element(on)),
      reduce: (on: boolean) => view.rerender(element(false, on)),
      unmount: () => view.unmount(),
    }
  }

  const floated = () => camera.position.clone().sub(seen.position)
  const bound = () => Math.min(FLOAT.amplitude, FLOAT.maxAngle * seen.position.length())

  it.each(holds)(
    '%s: drifts off the un-floated pose within the bound, which stays bit-identical through 600 s',
    (_, pinned) => {
      mount(pinned)
      // The pinned opening seats the camera on its first frame; from then on nothing moves it.
      frame?.(null, 1 / 60)
      run(0.1)
      const position = seen.position.clone()
      const quaternion = seen.quaternion.clone()
      const home = readPinnedOffset(
        createPinnedOffset(),
        position,
        new Vector3(...CENTER),
        ENVELOPE,
      )
      // Not yet calm for floatAfter: the camera is exactly where the rig put it.
      expect(camera.position.toArray()).toEqual(position.toArray())

      let largest = 0
      for (let i = 0; i < 600 * 60; i++) {
        frame?.(null, 1 / 60)
        largest = Math.max(largest, floated().length())
        expect(floated().length()).toBeLessThanOrEqual(bound() * (1 + 1e-9))
      }
      expect(largest).toBeGreaterThan(bound() / 2)
      expect(floated().length()).toBeGreaterThan(0)
      // Translation only: the orientation is the one the controls saw.
      expect(camera.quaternion.toArray()).toEqual(quaternion.toArray())
      expect(seen.quaternion.toArray()).toEqual(quaternion.toArray())
      // The un-floated pose and the pinned home it reads as are exactly where they started.
      expect(seen.position.toArray()).toEqual(position.toArray())
      const after = readPinnedOffset(
        createPinnedOffset(),
        seen.position,
        new Vector3(...CENTER),
        ENVELOPE,
      )
      expect(after).toEqual(home)
    },
  )

  it('returns the pinned view to the same home after a hold, as a rig that never floated does', () => {
    const landing = (float: boolean) => {
      const rig = mount(true, { float })
      run(30)
      const resting = seen.position.clone()
      // A click glides to a star, its panel holds the frame there and then lets it go; the return
      // goes to the remembered home.
      rig.scene.pose = { mode: 'focusing', targetId: 'star', target: [60, -80, 4] }
      rig.scene.view = { center: [60, -80, 4], held: true }
      run(6)
      expect(rig.scene.arrived).toHaveBeenCalledOnce()
      expect(camera.position.distanceTo(resting)).toBeGreaterThan(10)
      rig.scene.view = { center: CENTER, held: false }
      run(8)
      const landed = seen.position.clone()
      rig.unmount()
      return landed
    }
    expect(landing(true).toArray()).toEqual(landing(false).toArray())
  })

  const gestures = (pinned: boolean) =>
    (pinned ? orbits[0] : trackballs[0]) as unknown as InstanceType<typeof Gestures>

  // OrbitControls' wheel handler: announce, dolly about the target and re-aim, announce the end —
  // all between two frames.
  function wheel(pinned: boolean, scale: number) {
    gestures(pinned).announce('start')
    camera.position.multiplyScalar(scale)
    camera.lookAt(0, 0, 0)
    gestures(pinned).announce('end')
  }

  it.each(holds)(
    '%s: wheel input between frames lands exactly where it does without the float',
    (_, pinned) => {
      const wheeled = (float: boolean) => {
        const rig = mount(pinned, { float })
        run(5)
        wheel(pinned, 0.9)
        frame?.(null, 1 / 60)
        const landed = [...seen.position.toArray(), ...seen.quaternion.toArray()]
        run(0.2)
        wheel(pinned, 0.95)
        run(3)
        const settled = [...seen.position.toArray(), ...seen.quaternion.toArray()]
        rig.unmount()
        return { landed, settled }
      }
      const floating = wheeled(true)
      expect(floating).toEqual(wheeled(false))
    },
  )

  it.each(holds)('%s: a held pointer keeps the float off until it lifts', (_, pinned) => {
    mount(pinned)
    run(5)
    expect(floated().length()).toBeGreaterThan(0)
    const before = seen.position.clone()
    // The pointer goes down and stays still: the controls announce `start`, and the float comes
    // off at once, exactly.
    pointer('pointerdown', 1)
    gestures(pinned).announce('start')
    expect(camera.position.toArray()).toEqual(before.toArray())
    // An early `end` (a control that announces one per finger) does not end the hold.
    gestures(pinned).announce('end')
    for (let i = 0; i < 5 * 60; i++) {
      frame?.(null, 1 / 60)
      expect(camera.position.toArray()).toEqual(seen.position.toArray())
    }
    pointer('pointerup', 1)
    run(FLOAT.floatAfter + 1)
    expect(floated().length()).toBeGreaterThan(0)
  })

  // Primary is per pointer type: a mouse or pen goes down as primary while a touch is still held.
  // Its press must not forget the touch, or the float would return once the mouse or pen lifts.
  it.each(
    holds.flatMap(([name, pinned]) =>
      (['mouse', 'pen'] as const).map((other) => [name, other, pinned] as const),
    ),
  )('%s: a held touch keeps the float off through a %s press and release', (_, other, pinned) => {
    mount(pinned)
    run(5)
    expect(floated().length()).toBeGreaterThan(0)
    pointer('pointerdown', 1, { touch: true })
    gestures(pinned).announce('start')
    pointer('pointerdown', 7, { pen: other === 'pen', primary: true })
    pointer('pointerup', 7, { pen: other === 'pen', primary: true })
    for (let i = 0; i < 5 * 60; i++) {
      frame?.(null, 1 / 60)
      expect(camera.position.toArray()).toEqual(seen.position.toArray())
    }
    pointer('pointerup', 1, { touch: true })
    run(FLOAT.floatAfter + 1)
    expect(floated().length()).toBeGreaterThan(0)
  })

  it.each(holds)(
    '%s: a primary press forgets an older pointer of its type whose release never arrived',
    (_, pinned) => {
      mount(pinned)
      run(5)
      // A touch whose release was lost (no pointerup, no pointercancel).
      pointer('pointerdown', 3, { touch: true, primary: true })
      pointer('pointerdown', 4, { touch: true, primary: true })
      pointer('pointerup', 4, { touch: true, primary: true })
      run(FLOAT.floatAfter + 1)
      expect(floated().length()).toBeGreaterThan(0)
    },
  )

  // The free hold against a real TrackballControls on the rig's element: it sends `end` when one
  // finger of a pinch lifts and nothing on `pointercancel`.
  function mountRealTrackball() {
    realTrackball.on = true
    mount(false)
    const real = trackballs[0] as unknown as {
      screen: { left: number; top: number; width: number; height: number }
      update(): boolean
    }
    real.screen = { left: 0, top: 0, width: 800, height: 600 }
    const update = real.update.bind(real)
    real.update = () => {
      const changed = update()
      seen.wrote.copy(camera.position)
      return changed
    }
    run(5)
    expect(camera.position.distanceTo(seen.wrote)).toBeGreaterThan(0)
  }

  it('free: one finger lifting from a pinch keeps the float off while the other stays down', () => {
    mountRealTrackball()
    pointer('pointerdown', 1, { touch: true, x: 300 })
    pointer('pointerdown', 2, { touch: true, x: 500 })
    pointer('pointerup', 2, { touch: true, x: 500 })
    for (let i = 0; i < 5 * 60; i++) {
      frame?.(null, 1 / 60)
      expect(camera.position.toArray()).toEqual(seen.wrote.toArray())
    }
    pointer('pointerup', 1, { touch: true, x: 300 })
    run(FLOAT.floatAfter + 1)
    expect(camera.position.distanceTo(seen.wrote)).toBeGreaterThan(0)
  })

  it('free: a cancelled touch ends the gesture, though the trackball sends no end', () => {
    mountRealTrackball()
    pointer('pointerdown', 1, { touch: true })
    frame?.(null, 1 / 60)
    expect(camera.position.toArray()).toEqual(seen.wrote.toArray())
    pointer('pointercancel', 1, { touch: true })
    run(FLOAT.floatAfter + 1)
    expect(camera.position.distanceTo(seen.wrote)).toBeGreaterThan(0)
  })

  it.each(holds)(
    '%s: a camera written between frames by anyone else stands as written',
    (_, pinned) => {
      mount(pinned)
      run(5)
      expect(floated().length()).toBeGreaterThan(0)
      const moved = camera.position.clone().multiplyScalar(0.9)
      camera.position.copy(moved)
      frame?.(null, 1 / 60)
      // Neither overwritten nor adjusted: the pose is the new un-floated one, and the float is gone.
      expect(seen.position.toArray()).toEqual(moved.toArray())
      expect(camera.position.toArray()).toEqual(moved.toArray())
    },
  )

  it.each(holds)('%s: a camera moved by a control inside the frame ends calm', (_, pinned) => {
    mount(pinned)
    run(5)
    expect(floated().length()).toBeGreaterThan(0)
    seen.nudge = new Vector3(0.5, 0, 0)
    frame?.(null, 1 / 60)
    run(FLOAT.fadeOut + 0.05)
    expect(camera.position.toArray()).toEqual(seen.position.toArray())
  })

  // The boundary of calm is a rate a viewer cannot see: `stillRate` of the look distance per
  // second, or `stillRate` radians per second. Twice it ends calm; half of it is rest, and the
  // un-floated pose still follows the control. Pinned on both sides, at three frame rates.
  const rates = [30, 60, 120] as const
  const creeps = holds.flatMap(([hold, pinned]) =>
    (['position', 'orientation'] as const).flatMap((kind) =>
      rates.flatMap((hz) =>
        ([2, 0.5] as const).map((times) => [hold, kind, hz, times, pinned] as const),
      ),
    ),
  )
  it.each(creeps)(
    '%s: a continuous %s change at %i Hz, %f × stillRate',
    (_, kind, hz, times, pinned) => {
      mount(pinned)
      run(5)
      expect(floated().length()).toBeGreaterThan(0)
      const delta = 1 / hz
      const perFrame = times * FLOAT.stillRate * delta
      const lookDistance = seen.position.length()
      if (kind === 'position') {
        seen.creep = new Vector3(perFrame * lookDistance, 0, 0)
      } else {
        seen.turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), perFrame)
      }
      const from = seen.position.clone()
      const fromQuaternion = seen.quaternion.clone()
      const frames = Math.round(10 * hz)
      for (let i = 0; i < frames; i++) {
        frame?.(null, delta)
        const unfloated = seen.creep ? seen.position.clone().add(seen.creep) : seen.position
        const offset = camera.position.distanceTo(unfloated)
        if (times > 1 && i * delta > FLOAT.fadeOut + 0.05) expect(offset).toBe(0)
      }
      if (times < 1) {
        // At rest: floating, and the un-floated pose went where the control took it.
        const unfloated = seen.creep ? seen.position.clone().add(seen.creep) : seen.position
        expect(camera.position.distanceTo(unfloated)).toBeGreaterThan(0)
        if (kind === 'position') {
          expect(seen.position.distanceTo(from)).toBeCloseTo(
            (frames - 1) * perFrame * lookDistance,
            6,
          )
        } else {
          expect(seen.quaternion.angleTo(fromQuaternion)).toBeGreaterThan((frames - 2) * perFrame)
        }
      }
    },
  )

  it('floats again in the free hold after a damped TrackballControls drag zoom leaves its ulp residue', async () => {
    const { TrackballControls: Real } = await vi.importActual<
      typeof import('three/addons/controls/TrackballControls.js')
    >('three/addons/controls/TrackballControls.js')
    mount(false)
    run(5)
    expect(floated().length()).toBeGreaterThan(0)
    // A real trackball on the same camera does the zooming; the rig's control hands it update().
    const real = new Real(camera)
    applyTrackballFeel(real)
    real.update()
    seen.real = real
    gestures(false).announce('start')
    // A drag (or pinch) zoom: the pointer's screen height moves the zoom's end, and the damped
    // start chases it — the path that leaves a 1 ± ulp rescale running for good (a wheel's end
    // stays at 0, and its coast does stop exactly).
    ;(real as unknown as { _zoomEnd: { y: number } })._zoomEnd.y += 0.3
    gestures(false).announce('end')
    // While the zoom coasts visibly, the float is off: the camera is where the trackball left it.
    for (let i = 0; i < 30; i++) {
      frame?.(null, 1 / 60)
      expect(camera.position.toArray()).toEqual(seen.wrote.toArray())
    }
    run(10)
    // The residue is real: the trackball still rescales the camera in the last second …
    let changed = 0
    for (let i = 0; i < 60; i++) {
      const before = seen.position.clone()
      frame?.(null, 1 / 60)
      if (!seen.position.equals(before)) changed++
    }
    expect(changed).toBeGreaterThan(0)
    // … and the view, at rest to the eye, floats again.
    expect(camera.position.distanceTo(seen.wrote)).toBeGreaterThan(0)
  })

  it.each(holds)(
    '%s: a focus glide from a floating rest lands where it does without the float',
    (_, pinned) => {
      const glide = (float: boolean) => {
        const rig = mount(pinned, { float })
        run(5)
        rig.scene.pose = { mode: 'focusing', targetId: 'star', target: [25, 60, 4] }
        let arrivedAt: number[] | null = null
        rig.scene.arrived.mockImplementation(() => {
          arrivedAt = camera.position.toArray()
          rig.scene.pose = IDLE
        })
        let frames = 0
        while (!arrivedAt && frames < 600) {
          frame?.(null, 1 / 60)
          frames++
        }
        const calls = rig.scene.arrived.mock.calls.length
        rig.unmount()
        return { arrivedAt, frames, calls }
      }
      const floating = glide(true)
      expect(floating.arrivedAt).not.toBeNull()
      expect(floating).toEqual(glide(false))
      expect(floating.calls).toBe(1)
    },
  )

  it.each(holds)('%s: a suspended interval neither advances nor leaks the float', (_, pinned) => {
    const unbroken = mount(pinned)
    run(5)
    frame?.(null, 1 / 60)
    const next = camera.position.toArray()
    unbroken.unmount()

    camera = new PerspectiveCamera()
    const rig = mount(pinned)
    run(5)
    const before = seen.position.clone()
    const held = camera.position.clone()
    const heldQuaternion = camera.quaternion.clone()
    expect(held.distanceTo(before)).toBeGreaterThan(0)
    // The crossing takes the camera and flies it; on leaving it puts back the pose it captured.
    rig.suspend(true)
    camera.position.set(1, 2, 3)
    camera.quaternion.set(0, 0, 0, 1)
    run(3)
    camera.position.copy(held)
    camera.quaternion.copy(heldQuaternion)
    rig.suspend(false)
    frame?.(null, 1 / 60)
    expect(seen.position.toArray()).toEqual(before.toArray())
    // And the float picks up on the very frame it would have drawn next.
    expect(camera.position.toArray()).toEqual(next)
  })

  it.each(holds)('%s: reduced motion removes the float entirely', (_, pinned) => {
    const rig = mount(pinned, { reducedMotion: true })
    for (let i = 0; i < 10 * 60; i++) {
      frame?.(null, 1 / 60)
      expect(camera.position.toArray()).toEqual(seen.position.toArray())
    }
    // Turned on mid-float, it takes the drift off on the next frame.
    rig.reduce(false)
    run(5)
    expect(floated().length()).toBeGreaterThan(0)
    rig.reduce(true)
    frame?.(null, 1 / 60)
    expect(camera.position.toArray()).toEqual(seen.position.toArray())
  })
})
