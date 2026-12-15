import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three/webgpu'

import { VALUES } from '@cosimosi/config'

import {
  BAND_FOG_STRENGTH,
  bandFogDensity,
  bandFogSlices,
  createBandFogMesh,
  disposeBandFogMesh,
} from './BandFog.tsx'

describe('BandFog construction', () => {
  it('stacks every haze slice into one two-sided, non-picking additive instanced draw', () => {
    const mesh = createBandFogMesh({ zMin: 10, zMax: 15, radius: 120, intensity: 0.35 })

    // One draw and one pipeline for the whole gap: the slices differ by an instance attribute,
    // never by a second material — a distinct node graph per slice is a distinct WGSL compile.
    expect(mesh).toBeInstanceOf(THREE.InstancedMesh)
    expect(mesh.count).toBe(6)
    expect(mesh.geometry).toBeInstanceOf(THREE.CircleGeometry)

    const matrix = new THREE.Matrix4()
    const position = new THREE.Vector3()
    const z: number[] = []
    for (let index = 0; index < mesh.count; index++) {
      mesh.getMatrixAt(index, matrix)
      z.push(position.setFromMatrixPosition(matrix).z)
    }
    expect(z.map((value) => Number(value.toFixed(3)))).toEqual([
      10.714, 11.429, 12.143, 12.857, 13.571, 14.286,
    ])

    // The 1-|t| envelope across the gap: strongest at the center, fading to the band edges.
    const strengths = mesh.geometry.getAttribute(BAND_FOG_STRENGTH)
    expect(strengths).toBeInstanceOf(THREE.InstancedBufferAttribute)
    expect(strengths.count).toBe(mesh.count)
    const values = Array.from({ length: strengths.count }, (_, i) => strengths.getX(i))
    expect(values.map((value) => Number(value.toFixed(3)))).toEqual([
      0.07, 0.14, 0.21, 0.21, 0.14, 0.07,
    ])

    const normals = mesh.geometry.getAttribute('normal')
    for (let index = 0; index < normals.count; index++) {
      expect(normals.getZ(index)).toBe(1)
    }

    const material = mesh.material as THREE.MeshBasicNodeMaterial
    expect(material.side).toBe(THREE.DoubleSide)
    // three splits a transparent DoubleSide material into a back pass and a front pass unless told
    // not to — one material is only one draw with this off.
    expect(material.forceSinglePass).toBe(true)
    expect(material.transparent).toBe(true)
    expect(material.blending).toBe(THREE.AdditiveBlending)
    expect(material.depthTest).toBe(true)
    expect(material.depthWrite).toBe(false)
    expect(material.colorNode).toBeDefined()
    expect(material.opacityNode).toBeDefined()
    expect(mesh.renderOrder).toBe(-1)

    const intersections: THREE.Intersection[] = []
    mesh.raycast(new THREE.Raycaster(), intersections)
    expect(intersections).toEqual([])
  })

  it('disposes the geometry, the material and the instance buffer through the owning cleanup', () => {
    const mesh = createBandFogMesh({ zMin: 10, zMax: 15, radius: 120, intensity: 0.35 })
    const disposals = [
      vi.spyOn(mesh.geometry, 'dispose'),
      vi.spyOn(mesh.material as THREE.Material, 'dispose'),
      vi.spyOn(mesh, 'dispose'),
    ]

    disposeBandFogMesh(mesh)

    for (const dispose of disposals) expect(dispose).toHaveBeenCalledOnce()
  })
})

// VIS-53: the band fog's volume, measured on the density the slices stand for.
describe('BandFog density', () => {
  const band = {
    zMin: VALUES.forceSim.hippocampusZMax,
    zMax: 40,
    intensity: 0.35,
  }

  function integrate(from: number, to: number): number {
    const steps = 20_000
    const dz = (to - from) / steps
    let total = 0
    for (let i = 0; i < steps; i++) total += bandFogDensity(from + (i + 0.5) * dz, band) * dz
    return total
  }

  it('integrates to 2.4 × intensity across the band and to under 10% of that outside it', () => {
    const inside = integrate(band.zMin, band.zMax)
    expect(inside).toBeCloseTo(2.4 * band.intensity, 2)
    const span = band.zMax - band.zMin
    const outside = integrate(band.zMin - span, band.zMin) + integrate(band.zMax, band.zMax + span)
    expect(outside).toBeLessThan(0.1 * inside)
    expect(outside).toBe(0)
  })

  it('keeps the slices strongest at the gap centre and summing to the same light', () => {
    const slices = bandFogSlices(band)
    const strengths = slices.map(({ strength }) => strength)
    expect(strengths.reduce((sum, value) => sum + value, 0)).toBeCloseTo(2.4 * band.intensity, 12)
    strengths.forEach((value, index) => {
      expect(value).toBeCloseTo(strengths[strengths.length - 1 - index] ?? Number.NaN, 12)
    })
    expect(Math.max(...strengths)).toBeCloseTo(0.21 * (band.intensity / 0.35), 12)
    for (const slice of slices) {
      expect(slice.z).toBeGreaterThan(band.zMin)
      expect(slice.z).toBeLessThan(band.zMax)
    }
  })
})
