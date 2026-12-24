import * as T from 'three'
import { bronze, copper, gold, ivory, black, brass, lamp, pale } from './materials'
import { step } from './game.ts'

type V = [number, number, number]
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
const sub = (a: V, b: V) => add(a, mul(b, -1))
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: V) => mul(a, 1 / Math.hypot(...a))
const polar = (r: number, a: number, z: number): V => [r * Math.sin(a), r * Math.cos(a), z]
const lerp = (a: V, b: V, f: number) => add(a, mul(sub(b, a), f))
const tau = Math.PI * 2

// Bake bevels, rivets, tubes and inlays into static buffers per moving part.
class Lathe {
  coords: number[] = []
  normals: number[] = []
  codes: number[] = []
  angle = 0
  transform([x, y, z]: V): V {
    const c = Math.cos(this.angle),
      s = Math.sin(this.angle)
    return [c * x + s * y, c * y - s * x, z]
  }
  face(a: V, b: V, c: V, mat: number, normals?: V[]) {
    this.coords.push(...this.transform(a), ...this.transform(b), ...this.transform(c))
    const n = unit(cross(sub(b, a), sub(c, a)))
    for (const normal of normals ?? [n, n, n]) this.normals.push(...this.transform(normal))
    this.codes.push(mat, mat, mat)
  }
  quad(a: V, b: V, c: V, d: V, mat: number) {
    this.face(a, b, c, mat)
    this.face(c, d, a, mat)
  }
  pipe(a: V, b: V, r: number, mat: number, sides = 8) {
    const dir = unit(sub(b, a))
    const u = unit(cross(dir, Math.abs(dir[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1]))
    const v = cross(u, dir)
    const basis = (i: number) =>
      add(mul(u, Math.cos((i * tau) / sides)), mul(v, Math.sin((i * tau) / sides)))
    for (let i = 0; i < sides; i++) {
      const n = basis(i),
        m = basis(i + 1),
        rn = mul(n, r),
        rm = mul(m, r)
      const p = add(a, rn),
        q = add(b, rn),
        t = add(b, rm),
        s = add(a, rm)
      this.face(p, q, t, mat, [n, n, m])
      this.face(t, s, p, mat, [m, m, n])
    }
  }
  ring(center: V, r: number, width: number, mat: number, count = 48, start = 0, end = tau) {
    const [x, y, z] = center
    const point = (i: number, u: number, h: number): V =>
      add([x, y, z], polar(u, start + ((end - start) * i) / count, h))
    const bevel = width * 0.22
    const levels = [
      [r, -width * 0.65],
      [r, 0],
      [r - bevel, bevel],
      [r - width + bevel, bevel],
      [r - width, 0],
      [r - width, -width * 0.5],
    ]
    for (let j = 1; j < levels.length; j++) {
      const [u, h] = levels[j - 1],
        [t, k] = levels[j]
      for (let i = 0; i < count; i++) {
        this.quad(
          point(i, u, h),
          point(i + 1, u, h),
          point(i + 1, t, k),
          point(i, t, k),
          j === 1 ? bronze : mat,
        )
      }
    }
  }
  disk(p: V, r: number, mat: number, count = 18) {
    for (let i = 0; i < count; i++)
      this.face(
        p,
        add(p, polar(r, (i * tau) / count, 0)),
        add(p, polar(r, ((i + 1) * tau) / count, 0)),
        mat,
      )
  }
  pin(p: V, r: number, on = false, detail = true) {
    this.disk(p, r, black, 24)
    this.ring(p, r, r * 0.21, brass, 24)
    const q = add(p, [0, 0, r * 0.105])
    if (detail) this.ring(q, r * 0.65, r * 0.11, gold, 24)
    this.disk(q, r * 0.42, on ? lamp : copper, 16)
    if (!on)
      this.pipe(
        add(q, [-r * 0.29, -r * 0.15, 0.001]),
        add(q, [r * 0.29, r * 0.15, 0.001]),
        r * 0.07,
        bronze,
        4,
      )
  }
  // An inset plane, its four sloping edges and backing give each leaf real thickness.
  plate(points: V[], mat: number, inset = 0.05, engrave = false) {
    const center = mul(points.reduce(add), 1 / points.length)
    const inner = points.map((p) => add(lerp(p, center, inset), [0, 0, inset * 0.092]))
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length
      const a = points[i],
        b = points[j]
      this.face(inner[i], inner[j], add(center, [0, 0, inset * 0.092]), mat)
      this.quad(a, b, inner[j], inner[i], mat === black ? bronze : brass)
      this.quad(a, b, add(b, [0, 0, -0.024]), add(a, [0, 0, -0.024]), bronze)
      if (engrave) {
        const edge = (p: V) => add(lerp(p, center, 0.125), [0, 0, inset * 0.092 + 0.001])
        this.pipe(edge(a), edge(b), 0.00195, mat === ivory ? brass : gold, 4)
      }
    }
  }
  translateHinge() {
    for (let i = 2; i < this.coords.length; i += 3) this.coords[i] -= 0.168
  }
  finish() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.coords, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('finish', new T.Float32BufferAttribute(this.codes, 1))
    return geo
  }
}

function rosette() {
  const g = new Lathe()
  for (let i = 0; i < 6; i++) {
    g.angle = step * i
    g.face([0, 0, 0.1], [0, 1.14, 0], [0.5, 0.866, 0], brass)
    g.face([0, 0, 0.1], [-0.5, 0.866, 0], [0, 1.14, 0], i % 2 ? copper : ivory)
  }
  g.disk([0, 0, 0.11], 0.34, lamp, 6)
  return g.finish()
}

// Distant hearts are only tens of pixels wide. Use flat inlays instead of machined rings.
function smallChassis() {
  const g = new Lathe()
  g.disk([0, 0, 0], 0.82, black, 18)
  for (let i = 0; i < 6; i++) {
    g.angle = step * i
    g.pipe([0, 1.04, 0.04], [0.9, 0.52, 0.04], 0.035, gold, 5)
    for (const k of [-1, 1]) {
      g.face([0, 0.98, 0.12], [k * 0.44, 0.737, 0.04], [k * 0.28, 0.56, 0.05], brass)
      g.face([0, 0.25, 0.081], [k * 0.15, 0.265, 0.046], [k * 0.27, 0.54, 0.04], bronze)
    }
    g.disk([0, 1.018, 0.14], 0.09, copper, 8)
    g.disk([0, 1.018, 0.15], 0.046, lamp, 6)
  }
  g.disk([0, 0, 0.23], 0.32, black, 18)
  g.ring([0, 0, 0.24], 0.28, 0.071, gold, 18)
  return g.finish()
}

function chassis() {
  const g = new Lathe()
  g.disk([0, 0, -0.086], 0.79, black, 36)
  g.ring([0, 0, -0.052], 0.84, 0.055, bronze, 60)
  g.ring([0, 0, -0.043], 0.796, 0.018, gold, 60)
  g.ring([0, 0, -0.025], 0.65, 0.05, copper, 72)
  g.ring([0, 0, -0.032], 0.78, 0.008, brass, 72)
  for (let i = 0; i < 6; i++) {
    g.angle = step * i
    for (const k of [-1, 1]) {
      const along = (x: number, y: number, z: number): V => [k * x, y, z]
      const a = along(0.012, 1.067, 0.02),
        b = along(0.506, 0.782, 0.02)
      g.plate([a, b, along(0.47, 0.725, -0.005), along(0.01, 0.984, -0.005)], bronze)
      g.pipe(a, b, 0.012, gold)
      const p = along(0.065, 1.01, 0.058),
        q = along(0.469, 0.777, 0.058)
      g.pipe(p, q, 0.022, brass)
      g.pipe(along(0.07, 0.982, 0.053), along(0.45, 0.762, 0.053), 0.008, copper)
      for (const [u, v] of [
        [0.06, 0.22],
        [0.64, 0.85],
      ]) {
        g.pipe(lerp(p, q, u), lerp(p, q, v), 0.027, copper, 10)
        for (const j of [u, v]) g.pipe(lerp(p, q, j - 0.017), lerp(p, q, j + 0.017), 0.029, gold)
      }
      g.pipe(along(0.166, 0.284, 0.037), along(0.459, 0.798, 0.037), 0.013, gold)
      g.pipe(along(0.24, 0.41, 0.035), along(0.35, 0.598, 0.035), 0.021, bronze)
      g.plate(
        [along(0.013, 0.93, 0.112), along(0.407, 0.742, 0.087), along(0.28, 0.569, 0.036)],
        k === 1 ? copper : brass,
        0.05,
        true,
      )
      g.plate(
        [along(0.02, 0.292, 0.081), along(0.14, 0.258, 0.049), along(0.276, 0.534, 0.043)],
        k === 1 ? brass : copper,
      )
    }
    g.plate(
      [
        [0, 1.118, 0.097],
        [-0.117, 1.007, 0.102],
        [0, 0.88, 0.132],
        [0.117, 1.007, 0.102],
      ],
      copper,
    )
    g.pin([0, 1.018, 0.142], 0.079, true, true)
    g.pin([0.446, 0.772, 0.095], 0.043, false, false)
    g.pin([0.314, 0.545, 0.085], 0.022, false, false)
  }
  g.angle = 0
  g.disk([0, 0, 0.175], 0.323, black, 60)
  g.ring([0, 0, 0.18], 0.326, 0.023, gold, 60)
  g.ring([0, 0, 0.203], 0.29, 0.043, copper, 60)
  g.ring([0, 0, 0.22], 0.243, 0.016, gold, 60)
  g.ring([0, 0, 0.24], 0.207, 0.018, brass, 60)
  for (let i = 0; i < 6; i++) {
    g.angle = i * step
    g.pin([0, 0.297, 0.221], 0.024, false, false)
    g.ring([0, 0, 0.226], 0.275, 0.012, gold, 12, 0.17, step - 0.17)
  }
  return g.finish()
}

function wing(k: number, world: number, small: boolean) {
  const g = new Lathe()
  const bloom = world === 1 || world === 5
  const A: V = [0, 0.25, 0.168],
    B: V = [k * (bloom ? 0.205 : 0.26), 0.561, 0.067],
    C: V = [0, 0.931, 0.168]
  const D: V = [k * 0.139, 0.643, 0.199]
  if (small) {
    g.face(A, B, C, k === 1 ? copper : ivory)
    g.pipe(A, C, 0.012, gold, 3)
  } else if (world === 2 || bloom) {
    g.plate([A, B, D], k === 1 ? copper : ivory, 0.043, true)
    g.plate([D, B, C], k === 1 ? gold : pale)
    g.plate([A, D, C], k === 1 ? ivory : brass)
  } else {
    g.plate([A, B, C], k === 1 ? copper : ivory, 0.043, true)
    const m = lerp(A, C, 0.57)
    const tip = add(lerp(m, B, 0.2), [0, 0, 0.007])
    // A small engraved lozenge near the tip of each blade.
    const o = add(lerp(m, B, 0.27), [0, 0, 0.007])
    const end = add(lerp(m, B, 0.34), [0, 0, 0.007])
    g.face(tip, add(o, [0, 0.034, 0]), end, k === 1 ? gold : brass)
    g.face(end, add(o, [0, -0.034, 0]), tip, k === 1 ? ivory : bronze)
  }
  if (k === 1 && !small) {
    g.pipe(A, C, 0.009, gold)
    for (const y of [0.37, 0.79]) g.pipe([0, y, 0.168], [0, y + 0.045, 0.168], 0.015, brass)
  }
  g.translateHinge()
  return g.finish()
}

function wheel() {
  const g = new Lathe()
  for (let j = 0; j < 60; j++) {
    g.angle = (j * tau) / 60
    g.pipe([0, 0.255, 0.24], [0, j % 5 === 0 ? 0.282 : 0.269, 0.24], 0.003, j % 5 === 0 ? lamp : gold, 4)
  }
  return g.finish()
}

function linkage(d: number) {
  const g = new Lathe()
  // Local Y runs from the bearing to the satellite. Each family has a distinct truss.
  const n = [2, 1, 3, 1, 4, 2][d]
  const width = [0.09, 0.17, 0.085, 0.16, 0.067, 0.14][d]
  for (let i = 0; i < n; i++) {
    const y = i / n,
      mid = y + 0.5 / n,
      end = y + 1 / n
    for (const k of [-1, 1]) {
      const p: V = [0, y, 0],
        q: V = [k * width, mid, d === 5 ? k * 0.08 : 0.026],
        t: V = [0, end, 0]
      g.pipe(p, q, 0.01, gold)
      g.pipe(q, t, 0.01, copper)
      if (d !== 4) g.plate([p, q, t], k === 1 ? brass : ivory, 0.085)
      if (d === 1 || d === 3) g.pipe(p, [k * 0.23, 0.87, 0.032], 0.012, brass)
      if (d === 4) g.pin(q, 0.027, true, false)
    }
  }
  return g.finish()
}

export const geometries = () => ({
  base: chassis(),
  simple: smallChassis(),
  tiny: rosette(),
  wheel: wheel(),
  sphere: new T.SphereGeometry(1, 36, 24),
  links: Array.from({ length: 6 }, (_, d) => linkage(d)),
  wings: Array.from({ length: 6 }, (_, world) => [-1, 1].map((k) => wing(k, world, false))),
  distant: Array.from({ length: 6 }, (_, world) => [-1, 1].map((k) => wing(k, world, true))),
})
