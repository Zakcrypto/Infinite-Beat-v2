import * as T from 'three'
import { Game, clamp, step, worlds, type Fractal, type Rating } from './game.ts'
import { geometries } from './geometry'
import { metal, marble, flareMap } from './materials'
import { atmosphere, dialCanvas } from './ornaments'

export type VisualOptions = { quality: number; reduced: boolean; dim: boolean; strong: boolean }
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const axis = (d: number, r: number, h: number) =>
  new T.Vector3(Math.sin(d * step) * r, Math.cos(d * step) * r, h)
const location = (d: number) => axis(d, 1.56, 0.16)
const directions = Array.from({ length: 6 }, (_, d) => d)
const attach = <G extends T.Object3D>(group: T.Object3D, child: G) => {
  group.add(child)
  return child
}
const satelliteSize = 0.337

export class Scene {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private cam = new T.PerspectiveCamera(26, 1, 0.05, 30)
  private frame = attach(this.scene, new T.Group())
  private base = attach(this.frame, new T.Group())
  private geo = geometries()
  private metals = worlds.map((_, i) => metal(i))
  private sphereMaterial = marble()
  private flare = flareMap()
  private glowMaterials = worlds.map(
    (w) =>
      new T.SpriteMaterial({
        map: this.flare,
        color: w.light,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
  )
  private halo = attach(
    this.frame,
    new T.Mesh(
      new T.PlaneGeometry(3.072, 3.072),
      new T.MeshBasicMaterial({
        transparent: true,
        map: new T.CanvasTexture(dialCanvas(true)),
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  )
  private heart = this.makeHeart(this.base, false)
  private beacon = attach(
    this.base,
    new T.Mesh(
      new T.RingGeometry(0.313, 0.32, 80),
      new T.MeshBasicMaterial({
        transparent: true,
        blending: T.AdditiveBlending,
        color: 0xffcb71,
        depthWrite: false,
      }),
    ),
  )
  private satellites = directions.map((d) => {
    const group = attach(this.base, new T.Group())
    const link = attach(this.base, new T.Mesh(this.geo.links[d], this.metals[0]))
    const heart = this.makeHeart(group, true)
    const ring = attach(
      group,
      new T.Mesh(
        new T.TorusGeometry(1.21, 0.032, 5, 72),
        new T.MeshBasicMaterial({ color: 0xffde90, transparent: true }),
      ),
    )
    const wraps = attach(group, new T.Group())
    for (const i of directions) {
      const miniature = attach(wraps, new T.Mesh(this.geo.tiny, this.metals[0]))
      miniature.position.copy(axis(i, 1.35, 0))
      miniature.scale.setScalar(0.178)
    }
    const glow = attach(this.base, new T.Sprite(this.glowMaterials[0].clone()))
    const trail = attach(this.base, new T.Sprite(this.glowMaterials[0].clone()))
    return { link, group, heart, ring, wraps, glow, trail, born: -100, hit: -100, weight: 0 }
  })
  private incoming = this.makeHeart(this.frame, false)
  private travel?: { d: number; start: number; duration: number; from: number }
  private light = attach(this.base, new T.Sprite(this.glowMaterials[0].clone()))
  private beam = attach(
    this.base,
    new T.Mesh(
      new T.PlaneGeometry(0.045, 1),
      new T.MeshBasicMaterial({
        color: 0xffe2a2,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        map: this.flare,
      }),
    ),
  )
  private size = 1
  private radius = 1
  private scale = 1
  private ticks = 0
  private sample = 0
  private pixelRatio = 1
  private autoScale = 1
  private lastDepth = -1
  private familyAccent = 0
  private lastTime = 0
  private first = true
  private tilt = new T.Vector2()
  private shadow: HTMLCanvasElement
  private strain = directions.map(() => ({ x: 0, v: 0 }))
  finger = { d: -1, x: 0, y: 0, power: 0, turn: 0, down: false }
  orbit = 0
  constructor(
    canvas: HTMLCanvasElement,
    private options: VisualOptions,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.shadow = document.querySelector('#dust')!
    this.cam.position.z = 6
    this.halo.position.z = -0.125
    this.incoming.obj.visible = false
    this.resize()
    window.addEventListener('resize', () => this.resize())
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    this.size = Math.min(w, h)
    this.radius = Math.min(w * 0.395, h * 0.262)
    if (w / h < 0.8) this.radius = Math.min(w * 0.406, h * 0.231)
    this.cam.aspect = w / h
    this.cam.fov = (2 * Math.atan(h / (12 * this.radius)) * 180) / Math.PI
    this.cam.updateProjectionMatrix()
    this.pixelRatio = Math.max(
      this.options.quality === 0 ? 0.75 : 1,
      Math.min(devicePixelRatio, [1, 1.65, 2.4][this.options.quality]) * this.autoScale,
    )
    this.halo.material.map!.image = dialCanvas(w / h >= 0.5)
    this.halo.material.map!.needsUpdate = true
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(w, h, false)
    atmosphere(this.shadow)
  }
  capture() {
    const buffer = this.renderer.domElement
    const canvas = document.createElement('canvas')
    const w = (canvas.width = buffer.width),
      h = (canvas.height = buffer.height)
    const ctx = canvas.getContext('2d')!
    const style = getComputedStyle(document.body)
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.47)
    gradient.addColorStop(0, style.getPropertyValue('--sky'))
    gradient.addColorStop(1, style.getPropertyValue('--edge'))
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(this.shadow, 0, 0, w, h)
    this.renderer.render(this.scene, this.cam)
    ctx.drawImage(buffer, 0, 0)
    return canvas.toDataURL('image/png')
  }
  configure() {
    this.autoScale = 1
    this.resize()
  }
  get busy() {
    return !!this.travel
  }
  reset() {
    this.lastDepth = -1
    this.first = true
    this.travel = undefined
    this.incoming.obj.visible = false
    for (const sat of this.satellites) {
      sat.born = sat.hit = -100
    }
    this.orbit = 0
  }
  strike(d: number, time: number, rating: Rating, fresh: boolean) {
    const sat = this.satellites[d]
    if (fresh && rating !== 'Miss') sat.born = time
    sat.hit = time
    sat.weight = { Miss: -0.23, OK: 0.46, Good: 0.74, Perfect: 1, Libre: 0.88 }[rating]
  }
  enter(d: number, start: number, bpm: number, game: Game) {
    if (this.travel || (game.child(d)?.energy ?? 0) < 3) return
    this.travel = { d, start, duration: Math.max(1.35, 240 / bpm), from: this.scale }
    this.dress(this.incoming, game.child(d)!, false)
    this.incoming.obj.position.copy(location(d))
    this.incoming.obj.scale.setScalar(satelliteSize)
  }
  private makeHeart(parent: T.Group, small: boolean) {
    const obj = attach(parent, new T.Group())
    const base = attach(obj, new T.Mesh(small ? this.geo.simple : this.geo.base, this.metals[0]))
    const wheel = attach(obj, new T.Mesh(this.geo.wheel, this.metals[0]))
    wheel.visible = !small
    const wings = directions.map((i) => {
      const joint = attach(obj, new T.Group())
      joint.rotation.z = -i * step
      joint.position.z = 0.168
      return this.geo.wings[0].map((g) => attach(joint, new T.Mesh(g, this.metals[0])))
    })
    const orb = attach(obj, new T.Mesh(this.geo.sphere, this.sphereMaterial))
    orb.position.z = 0.245
    const glow = attach(obj, new T.Sprite(this.glowMaterials[0]))
    glow.position.z = 0.442
    return { obj, base, wings, wheel, orb, glow, seed: 0 }
  }
  private dress(h: ReturnType<Scene['makeHeart']>, node: Fractal, small: boolean) {
    const w = node.depth % worlds.length
    h.seed = node.seed
    h.base.material = h.wheel.material = this.metals[w]
    h.glow.material = this.glowMaterials[w]
    for (const pair of h.wings)
      pair.forEach((m, k) => {
        m.geometry = (small ? this.geo.distant : this.geo.wings)[w][k]
        m.material = this.metals[w]
      })
  }
  private animate(h: ReturnType<Scene['makeHeart']>, t: number, pulse: number, small: boolean) {
    h.orb.scale.setScalar((small ? 0.17 : 0.165) + 0.012 * pulse - (this.finger.down && !small ? 0.012 : 0))
    h.glow.scale.setScalar(0.85 + pulse * 0.29)
    h.wheel.rotation.z = t * 0.087 + this.orbit + this.finger.turn
    const bend = this.options.reduced ? 0.016 : 0.068
    for (let i = 0; i < 6; i++) {
      const fold =
        bend * (0.72 + Math.sin(t * 1.2 + i * step + (h.seed % 24)) * 0.62) +
        (i === this.familyAccent ? 0.115 : 0)
      const open = fold + (h === this.heart ? this.strain[i].x : 0)
      h.wings[i][0].rotation.y = open
      h.wings[i][1].rotation.y = -open
    }
  }
  frameAt(game: Game, t: number, beat: number, bands: number[], onEnter: () => void) {
    const dt = clamp(t - this.lastTime, 0.06)
    this.lastTime = t
    const { dim, reduced, strong } = this.options
    const phase = beat - Math.floor(beat)
    const echo = game.subdivisions === 2 && phase > 0.5 ? 0.52 * Math.exp(-12 * (phase - 0.5)) : 0
    const pulse = clamp(Math.exp(-phase * 6) + echo + bands[0] * 0.4)
    const flow = game.flow * 0.01
    const strength = dim ? 0.48 : 1
    this.beacon.position.z = 0.246
    this.beacon.scale.setScalar(1 + phase * (reduced ? 0.1 : 0.53))
    this.beacon.material.opacity = (strong ? 0.93 : 0.54) * strength * (1 - phase) ** 3
    const trans = this.travel
    const travel = trans ? ease((t - trans.start) / trans.duration) : 0
    const depth = game.root.depth
    const world = depth % 6
    if (this.lastDepth !== depth) {
      this.dress(this.heart, game.root, false)
      this.lastDepth = depth
      this.familyAccent = game.root.axis
      document.body.style.setProperty('--sky', game.world.sky)
      document.body.style.setProperty('--edge', game.world.edge)
    }
    if (trans && travel > 0.3) {
      document.body.style.setProperty('--sky', worlds[(depth + 1) % 6].sky)
      document.body.style.setProperty('--edge', worlds[(depth + 1) % 6].edge)
    }
    this.metals[world].uniforms.power.value = pulse * strength
    this.sphereMaterial.uniforms.power.value = pulse * strength
    this.sphereMaterial.uniforms.time.value = t
    this.sphereMaterial.uniforms.tint.value
      .set(game.world.light)
      .lerp(new T.Color(worlds[(depth + 1) % 6].light), travel)
      .convertLinearToSRGB()
    for (const m of this.glowMaterials) m.opacity = (0.54 + pulse * 0.32 + flow * 0.14) * strength
    const branches = game.root.children.some((v) => v !== null)
    const target = branches ? Math.min(0.61, (this.size * 0.46) / (2.02 * this.radius)) : 1
    this.scale = this.first ? target : T.MathUtils.damp(this.scale, target, 4.7, dt)
    this.first = false
    const scale = trans ? trans.from * (1 / (satelliteSize * trans.from)) ** travel : this.scale
    const guides = game.guides(Math.floor(beat + 0.6))
    const guidePower = (Math.cos((beat + 0.03) * Math.PI * 2) + 1) * 0.5
    this.halo.material.opacity = (branches ? 0.57 : 1) * (1 - Math.sin(travel * Math.PI))
    this.halo.rotation.z = reduced ? 0 : Math.sin(t * 0.27) * 0.017
    this.halo.scale.setScalar((1 + 0.01 * pulse) * T.MathUtils.lerp(1, 1 / scale, travel))
    this.frame.scale.setScalar(scale)

    this.base.visible = travel < 0.995
    this.base.position.set(0, 0, 0)
    const motion = reduced ? 0 : 1
    const bass = Math.max(0, 1 - (t - this.satellites[3].hit) * 2.1) * motion
    const spin = Math.max(0, 1 - (t - this.satellites[5].hit) * 1.3) * motion
    const expansion =
      1 + motion * (0.005 * Math.sin(t * 1.6) + 0.006 * pulse + 0.014 * bands[0] + bass * 0.045)
    this.tilt.lerp(new T.Vector2(this.finger.x * 0.16, this.finger.y * 0.16), 1 - Math.exp(-dt * 8))
    this.frame.rotation.set(
      0.083 + motion * (Math.sin(t * 0.52) * 0.047 + this.tilt.y),
      -0.07 + motion * (Math.cos(t * 0.35) * 0.062 + this.tilt.x),
      spin * Math.sin(spin * Math.PI) * 0.17,
    )
    this.base.scale.setScalar(expansion)
    this.animate(this.heart, t, pulse, false)
    this.light.visible = this.beam.visible = this.finger.down && this.finger.power > 0.01
    const len = Math.hypot(this.finger.x, this.finger.y)
    this.light.position.set(this.finger.x, this.finger.y, 0.46)
    this.light.scale.setScalar(0.26)
    this.beam.scale.set(0.12, len * 2.7, 1)
    this.beam.rotation.z = -Math.atan2(this.finger.x, this.finger.y)
    this.beam.position.set(this.finger.x * 0.5, this.finger.y * 0.5, 0.436)
    this.light.material.opacity = this.beam.material.opacity = 0.86 * strength
    if (trans) {
      this.base.scale.setScalar(T.MathUtils.lerp(expansion, 1, travel))
      const pos = location(trans.d)
      this.base.position.copy(pos).multiplyScalar(-travel)
      this.base.position.z -= ease((travel - 0.69) / 0.31) * 2.1
      this.incoming.obj.position.copy(pos).multiplyScalar(1 - travel)
      this.incoming.obj.visible = travel > 0.07
      this.animate(this.incoming, t, pulse, false)
      this.frame.rotation.x += motion * 0.21 * Math.sin(Math.PI * travel)
    }
    for (const d of directions) {
      const sat = this.satellites[d],
        node = game.child(d)
      const since = t - sat.hit
      const impulse = Math.exp(-since * 4.6) * sat.weight
      const hint = guides.includes(d) ? 0.3 + guidePower * 0.7 : 0
      const pull = this.finger.d === d ? this.finger.power : 0
      const spring = this.strain[d]
      const intensity = clamp(
        pull * 0.8 + impulse * 1.34 + 0.16 * hint + flow * pulse * 0.065 + bands[1] * 0.09,
        1.08,
      )
      // Integrate in bounded substeps so that damping stays stable at low frame rates.
      for (let time = dt; time > 0; time -= 0.012) {
        const h = Math.min(time, 0.012)
        spring.v += ((intensity - spring.x) * 369 - 27 * spring.v) * h
        spring.x += spring.v * h
      }
      sat.glow.position.copy(axis(d, 1.019, 0.18))
      sat.glow.material.color.set(game.world.light)
      sat.glow.scale.setScalar(
        0.165 + hint * (strong ? 0.56 : 0.35) + pull * 0.31 + Math.abs(impulse) * 0.38,
      )
      sat.glow.material.opacity = strength * clamp(0.39 + hint * 0.8 + pull + impulse)
      sat.trail.visible = since < 0.39 || !!hint
      sat.trail.position.copy(
        axis(d, since < 0.39 ? 0.21 + clamp(since / 0.39) * 1.32 : 1.327 - phase * 0.32, 0.283),
      )
      sat.trail.scale.setScalar(since < 0.39 ? 0.27 : strong ? 0.21 : 0.12)
      sat.trail.material.opacity = strength * (since < 0.39 ? 1 - since / 0.39 : hint)
      sat.group.visible = sat.link.visible = !!node
      if (!node) continue
      if (sat.heart.seed !== node.seed) this.dress(sat.heart, node, true)
      const growth = ease((t - sat.born) * 1.8)
      const selected = trans?.d === d
      sat.group.visible = !(selected && travel > 0.07)
      const mature = node.energy >= 3
      const size = mature ? satelliteSize : 0.178 + node.energy * 0.044
      const radius = 1.02 + 0.54 * growth
      sat.group.position.copy(axis(d, radius, 0.16 + Math.sin(t * 2 + d) * 0.033 * motion * (1 - travel)))
      sat.group.scale.setScalar(
        size *
          growth *
          (1 + pulse * 0.039 + Math.max(0, impulse) * 0.18) *
          (selected ? 1 : 1 - 0.74 * travel),
      )
      sat.group.rotation.z = (1 - growth) * step + (selected ? 0 : Math.sin(t * 0.95 + d) * 0.071 * motion)
      sat.group.rotation.x = (1 - growth) * 1.36
      sat.link.material = this.metals[world]
      sat.link.position.copy(axis(d, 1.01, 0.108))
      sat.link.rotation.z = -step * d
      sat.link.scale.set(growth * (1 + Math.max(0, impulse)), 0.55 * growth, 1)
      if (d === 1) sat.link.scale.x *= 0.8 + 0.08 * node.energy
      if (d === 4) sat.link.scale.x *= 1 + 0.19 * motion * Math.sin(beat * Math.PI * 4)
      if (d === 5) sat.link.rotateY(motion * (t + this.orbit))
      if (d === 2) sat.group.rotation.z += motion * impulse * 0.56
      if (d === 0) sat.group.rotation.x += motion * impulse * 0.65
      sat.ring.visible = mature
      sat.ring.material.opacity = 0.62 + 0.38 * pulse
      sat.ring.scale.setScalar(1 + 0.067 * pulse)
      const motif = game.root.motif
      sat.wraps.visible = node.energy >= 5 || motif === 'Rosace' || (motif === 'Couronne' && mature)
      if (motif === 'Spirale') sat.group.rotation.z += motion * t * 0.36
      if (motif === 'Symétrie' && game.child((d + 3) % 6)) sat.ring.scale.setScalar(1.07 + 0.12 * pulse)
      sat.wraps.rotation.z = (node.seed % 6) * step + t * 0.13 * motion
      this.animate(sat.heart, t, pulse, true)
    }
    this.renderer.render(this.scene, this.cam)
    if (trans && travel === 1) {
      this.travel = undefined
      this.incoming.obj.visible = false
      this.scale = 1
      this.strain.forEach((s) => (s.x = s.v = 0))
      game.enter(trans.d)
      onEnter()
    }
    if (++this.ticks === 48) {
      if (
        this.sample &&
        t - this.sample > 1.3 &&
        this.pixelRatio > (this.options.quality === 0 ? 0.76 : 1.01) &&
        this.options.quality < 2
      ) {
        this.autoScale *= 0.82
        this.resize()
      }
      this.sample = t
      this.ticks = 0
    }
  }
}
