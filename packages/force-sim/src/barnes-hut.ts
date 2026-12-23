import { forceSimCoordinateOffset } from './graph.ts'

// Approximation-internal constants of the Barnes-Hut octree, not layout tuning surfaced to
// config: the opening angle (accuracy/speed of the far-cell approximation), the cell-size
// epsilon that avoids a zero-width split, and the distance softening that avoids a singular
// near-field force. They govern how the O(n log n) approximation is computed, not the shape
// of the emergent layout (that is `repulsion`, which does flow through config).
const BARNES_HUT_THETA = 0.72
const MIN_HALF_SIZE = 0.000001
const SOFTENING = 0.5

// The octree lives in module-owned typed arrays that every call rebuilds from cell 0, so a tick
// allocates nothing once the arrays have grown to the largest tree seen. A cell is a row of
// `CELL_STRIDE` floats plus a row of `LINK_STRIDE` integers (cell ids and body indices, `NONE`
// when absent); a split claims one block of `CHILD_SLOTS` child cell ids. Nothing is read from
// an earlier call: `createCell` and `createChildBlock` rewrite every field of the row they hand
// out, which is what keeps two simulations that call in turn independent of each other. The
// function is synchronous and non-reentrant, so the shared arrays are never observed mid-build.
const CELL_STRIDE = 8
const CELL_CX = 0
const CELL_CY = 1
const CELL_CZ = 2
const CELL_HALF = 3
const CELL_MASS = 4
const CELL_MASS_X = 5
const CELL_MASS_Y = 6
const CELL_MASS_Z = 7
const LINK_STRIDE = 4
const LINK_BODY = 0
const LINK_CHILDREN = 1
const LINK_FIRST_CHILD = 2
const LINK_NEXT = 3
const CHILD_SLOTS = 8
const NONE = -1
const ROOT_CELL = 0
const MAX_DEPTH = 32
const INITIAL_CELL_CAPACITY = 64

let cells = new Float64Array(INITIAL_CELL_CAPACITY * CELL_STRIDE)
let links = new Int32Array(INITIAL_CELL_CAPACITY * LINK_STRIDE)
let childSlots = new Int32Array(INITIAL_CELL_CAPACITY * CHILD_SLOTS)
let cellCount = 0
let childBlockCount = 0

export function applyBarnesHutRepulsion(
  positions: Float64Array,
  nodeIndices: readonly number[],
  forces: Float64Array,
  coefficient: number,
): void {
  if (nodeIndices.length < 2 || coefficient === 0) return

  buildTree(positions, nodeIndices)
  for (const nodeIndex of nodeIndices) {
    applyRepulsionToBody(positions, forces, nodeIndex, coefficient)
  }
}

function buildTree(positions: Float64Array, nodeIndices: readonly number[]): void {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let minZ = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  let maxZ = Number.NEGATIVE_INFINITY

  for (const nodeIndex of nodeIndices) {
    const offset = forceSimCoordinateOffset(nodeIndex)
    const x = positions[offset]
    const y = positions[offset + 1]
    const z = positions[offset + 2]
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    minZ = Math.min(minZ, z)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
    maxZ = Math.max(maxZ, z)
  }

  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const cz = (minZ + maxZ) / 2
  const half = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1) / 2 + MIN_HALF_SIZE

  cellCount = 0
  childBlockCount = 0
  const root = createCell(cx, cy, cz, half)
  for (const nodeIndex of nodeIndices) insert(root, positions, nodeIndex, 0)
  threadTree()
}

function createCell(cx: number, cy: number, cz: number, half: number): number {
  const cell = cellCount
  cellCount += 1
  if (cellCount * CELL_STRIDE > cells.length) {
    cells = grownFloats(cells)
    links = grownInts(links)
  }

  const base = cell * CELL_STRIDE
  cells[base + CELL_CX] = cx
  cells[base + CELL_CY] = cy
  cells[base + CELL_CZ] = cz
  cells[base + CELL_HALF] = half
  cells[base + CELL_MASS] = 0
  cells[base + CELL_MASS_X] = 0
  cells[base + CELL_MASS_Y] = 0
  cells[base + CELL_MASS_Z] = 0
  const link = cell * LINK_STRIDE
  links[link + LINK_BODY] = NONE
  links[link + LINK_CHILDREN] = NONE
  links[link + LINK_FIRST_CHILD] = NONE
  links[link + LINK_NEXT] = NONE
  return cell
}

function createChildBlock(): number {
  const block = childBlockCount * CHILD_SLOTS
  childBlockCount += 1
  if (block + CHILD_SLOTS > childSlots.length) childSlots = grownInts(childSlots)
  childSlots.fill(NONE, block, block + CHILD_SLOTS)
  return block
}

function grownFloats(source: Float64Array): Float64Array<ArrayBuffer> {
  const grown = new Float64Array(source.length * 2)
  grown.set(source)
  return grown
}

function grownInts(source: Int32Array): Int32Array<ArrayBuffer> {
  const grown = new Int32Array(source.length * 2)
  grown.set(source)
  return grown
}

function insert(cell: number, positions: Float64Array, nodeIndex: number, depth: number): void {
  const offset = forceSimCoordinateOffset(nodeIndex)
  const x = positions[offset]
  const y = positions[offset + 1]
  const z = positions[offset + 2]
  const base = cell * CELL_STRIDE
  const link = cell * LINK_STRIDE
  const previousMass = cells[base + CELL_MASS]
  const mass = previousMass + 1

  cells[base + CELL_MASS] = mass
  cells[base + CELL_MASS_X] = (cells[base + CELL_MASS_X] * previousMass + x) / mass
  cells[base + CELL_MASS_Y] = (cells[base + CELL_MASS_Y] * previousMass + y) / mass
  cells[base + CELL_MASS_Z] = (cells[base + CELL_MASS_Z] * previousMass + z) / mass

  if (links[link + LINK_CHILDREN] === NONE && links[link + LINK_BODY] === NONE) {
    links[link + LINK_BODY] = nodeIndex
    return
  }

  if (cells[base + CELL_HALF] <= MIN_HALF_SIZE || depth > MAX_DEPTH) {
    links[link + LINK_BODY] = NONE
    return
  }

  if (links[link + LINK_CHILDREN] === NONE) {
    const existing = links[link + LINK_BODY]
    const block = createChildBlock()
    links[link + LINK_BODY] = NONE
    links[link + LINK_CHILDREN] = block
    if (existing !== NONE) insertIntoChild(cell, positions, existing, depth + 1)
  }

  insertIntoChild(cell, positions, nodeIndex, depth + 1)
}

function insertIntoChild(
  cell: number,
  positions: Float64Array,
  nodeIndex: number,
  depth: number,
): void {
  const offset = forceSimCoordinateOffset(nodeIndex)
  const x = positions[offset]
  const y = positions[offset + 1]
  const z = positions[offset + 2]
  const base = cell * CELL_STRIDE
  const cx = cells[base + CELL_CX]
  const cy = cells[base + CELL_CY]
  const cz = cells[base + CELL_CZ]
  const slot =
    links[cell * LINK_STRIDE + LINK_CHILDREN] +
    ((x >= cx ? 1 : 0) | (y >= cy ? 2 : 0) | (z >= cz ? 4 : 0))
  let child = childSlots[slot]

  if (child === NONE) {
    const childHalf = cells[base + CELL_HALF] / 2
    child = createCell(
      cx + (x >= cx ? childHalf : -childHalf),
      cy + (y >= cy ? childHalf : -childHalf),
      cz + (z >= cz ? childHalf : -childHalf),
      childHalf,
    )
    childSlots[slot] = child
  }

  insert(child, positions, nodeIndex, depth)
}

// Threads the finished tree for the walk: every split cell points at its first present child, and
// every cell points at the cell a depth-first walk in child-slot order visits once this cell's
// subtree is done. A child is always created after its parent, so one pass in creation order sees
// a parent's own `LINK_NEXT` before it hands it to that parent's last child.
function threadTree(): void {
  links[ROOT_CELL * LINK_STRIDE + LINK_NEXT] = NONE

  for (let cell = 0; cell < cellCount; cell += 1) {
    const link = cell * LINK_STRIDE
    const block = links[link + LINK_CHILDREN]
    if (block === NONE) continue

    let next = links[link + LINK_NEXT]
    for (let slot = block + CHILD_SLOTS - 1; slot >= block; slot -= 1) {
      const child = childSlots[slot]
      if (child === NONE) continue
      links[child * LINK_STRIDE + LINK_NEXT] = next
      next = child
    }
    links[link + LINK_FIRST_CHILD] = next
  }
}

// Depth-first walk in child-slot order, the order in which the contributions are summed: a cell
// taken as a whole (a leaf, or one far enough for the opening angle) steps to `LINK_NEXT`, an
// opened one to `LINK_FIRST_CHILD`. Every cell the walk reaches holds at least one body.
function applyRepulsionToBody(
  positions: Float64Array,
  forces: Float64Array,
  targetIndex: number,
  coefficient: number,
): void {
  const cellRows = cells
  const linkRows = links
  const offset = forceSimCoordinateOffset(targetIndex)
  const x = positions[offset]
  const y = positions[offset + 1]
  const z = positions[offset + 2]
  let forceX = forces[offset]
  let forceY = forces[offset + 1]
  let forceZ = forces[offset + 2]
  let cell = ROOT_CELL

  while (cell !== NONE) {
    const base = cell * CELL_STRIDE
    const link = cell * LINK_STRIDE
    const firstChild = linkRows[link + LINK_FIRST_CHILD]
    if (firstChild === NONE && linkRows[link + LINK_BODY] === targetIndex) {
      cell = linkRows[link + LINK_NEXT]
      continue
    }

    const dx = x - cellRows[base + CELL_MASS_X]
    const dy = y - cellRows[base + CELL_MASS_Y]
    const dz = z - cellRows[base + CELL_MASS_Z]
    const distanceSquared = dx * dx + dy * dy + dz * dz + SOFTENING
    const distance = Math.sqrt(distanceSquared)
    const width = cellRows[base + CELL_HALF] * 2

    if (firstChild === NONE || width / distance < BARNES_HUT_THETA) {
      const magnitude = (coefficient * cellRows[base + CELL_MASS]) / distanceSquared
      forceX += (dx / distance) * magnitude
      forceY += (dy / distance) * magnitude
      forceZ += (dz / distance) * magnitude
      cell = linkRows[link + LINK_NEXT]
    } else {
      cell = firstChild
    }
  }

  forces[offset] = forceX
  forces[offset + 1] = forceY
  forces[offset + 2] = forceZ
}
