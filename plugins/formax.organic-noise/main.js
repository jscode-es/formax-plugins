// "Organic noise" plugin for ForMax: displaces vertices along their normals with smooth 3D
// noise (fractal value noise), or smooths the surface (Laplacian). Vertices that share a
// position (UV or normal seams) move together, so the mesh never cracks open.

function weld(positions) {
  // Group vertex indices by position, so split copies of a vertex move as one.
  const key = new Map()
  const group = new Uint32Array(positions.length / 3)
  let count = 0
  for (let i = 0; i < group.length; i++) {
    const k = `${positions[i * 3].toFixed(6)},${positions[i * 3 + 1].toFixed(6)},${positions[i * 3 + 2].toFixed(6)}`
    let g = key.get(k)
    if (g === undefined) {
      g = count++
      key.set(k, g)
    }
    group[i] = g
  }
  return { group, count }
}

function groupNormals(positions, indices, group, count) {
  const n = new Float32Array(count * 3)
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx // area-weighted
    for (const v of [indices[t], indices[t + 1], indices[t + 2]]) {
      const g = group[v] * 3
      n[g] += nx
      n[g + 1] += ny
      n[g + 2] += nz
    }
  }
  for (let g = 0; g < count; g++) {
    const l = Math.hypot(n[g * 3], n[g * 3 + 1], n[g * 3 + 2]) || 1
    n[g * 3] /= l
    n[g * 3 + 1] /= l
    n[g * 3 + 2] /= l
  }
  return n
}

function bboxDiagonal(p) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
    if (p[i + k] < min[k]) min[k] = p[i + k]
    if (p[i + k] > max[k]) max[k] = p[i + k]
  }
  return Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1
}

// Deterministic hash → [-1, 1] for a lattice point.
function hash(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h & 0xffff) / 32767.5 - 1
}
const fade = (t) => t * t * (3 - 2 * t)

function valueNoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi)
  const lerp = (a, b, t) => a + (b - a) * t
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz)
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), xf), lerp(c(0, 1, 0), c(1, 1, 0), xf), yf),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), xf), lerp(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  )
}

function fractal(x, y, z) {
  let sum = 0, amp = 0.5, freq = 1
  for (let o = 0; o < 4; o++) {
    sum += amp * valueNoise(x * freq, y * freq, z * freq)
    amp *= 0.5
    freq *= 2
  }
  return sum
}

async function selectedMeshes() {
  const out = []
  for (const id of await formax.scene.selection()) {
    const mesh = await formax.scene.getMesh(id)
    if (mesh) out.push({ id, mesh })
  }
  if (!out.length) await formax.ui.toast('Select a mesh first · Selecciona una malla', 'error')
  return out
}

async function noise(strength) {
  for (const { id, mesh } of await selectedMeshes()) {
    const p = mesh.positions
    const { group, count } = weld(p)
    const normals = groupNormals(p, mesh.indices, group, count)
    const size = bboxDiagonal(p)
    const amplitude = size * strength
    const scale = 6 / size // a few bumps across the object
    const offset = new Float32Array(count)
    const done = new Uint8Array(count)
    for (let i = 0; i < group.length; i++) {
      const g = group[i]
      if (!done[g]) {
        offset[g] = fractal(p[i * 3] * scale, p[i * 3 + 1] * scale, p[i * 3 + 2] * scale) * amplitude
        done[g] = 1
      }
    }
    for (let i = 0; i < group.length; i++) {
      const g = group[i]
      for (let k = 0; k < 3; k++) p[i * 3 + k] += normals[g * 3 + k] * offset[g]
    }
    await formax.scene.replaceMesh(id, mesh)
  }
}

formax.commands.register('noise', () => noise(0.015))
formax.commands.register('noise-strong', () => noise(0.04))

formax.commands.register('smooth', async () => {
  for (const { id, mesh } of await selectedMeshes()) {
    const p = mesh.positions
    const { group, count } = weld(p)
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < group.length; i++) for (let k = 0; k < 3; k++) pos[group[i] * 3 + k] = p[i * 3 + k]
    const neighbours = Array.from({ length: count }, () => new Set())
    const t = mesh.indices
    for (let i = 0; i < t.length; i += 3) {
      const a = group[t[i]], b = group[t[i + 1]], c = group[t[i + 2]]
      neighbours[a].add(b).add(c)
      neighbours[b].add(a).add(c)
      neighbours[c].add(a).add(b)
    }
    for (let pass = 0; pass < 2; pass++) {
      const next = new Float32Array(pos)
      for (let g = 0; g < count; g++) {
        const ns = neighbours[g]
        if (!ns.size) continue
        const avg = [0, 0, 0]
        for (const n of ns) for (let k = 0; k < 3; k++) avg[k] += pos[n * 3 + k]
        for (let k = 0; k < 3; k++) next[g * 3 + k] = pos[g * 3 + k] + 0.5 * (avg[k] / ns.size - pos[g * 3 + k])
      }
      pos.set(next)
    }
    for (let i = 0; i < group.length; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = pos[group[i] * 3 + k]
    await formax.scene.replaceMesh(id, mesh)
  }
})
