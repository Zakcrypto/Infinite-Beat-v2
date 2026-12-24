export const families = ['Mélodie', 'Synthé', 'Percussions', 'Basse', 'Charleston', 'Atmosphère']
export const worlds = [
  { name: 'Origin', sky: '#112c44', edge: '#030914', light: '#ffb357' },
  { name: 'Bloom', sky: '#105149', edge: '#021414', light: '#ffe493' },
  { name: 'Crystal', sky: '#164965', edge: '#050f21', light: '#66fff1' },
  { name: 'Orbit', sky: '#162f6c', edge: '#07081d', light: '#94bdff' },
  { name: 'Ember', sky: '#682923', edge: '#180911', light: '#ff8341' },
  { name: 'Aether', sky: '#462c64', edge: '#10091f', light: '#ffcaed' },
]
export const flows = ['Éveil', 'Résonance', 'Expansion', 'Transe', 'Infini']
export const step = Math.PI / 3
export const clamp = (x: number, max = 1) => Math.min(max, Math.max(0, x))
export const direction = (dx: number, dy: number) => (Math.round(Math.atan2(dx, -dy) / step) + 6) % 6
export type Mode = 'Journey' | 'Freestyle'
export type Rating = 'Perfect' | 'Good' | 'OK' | 'Miss' | 'Libre'
export const windows = [50, 110, 170]

export function judge(deltaMs: number, periodMs: number, difficulty = 1): Rating {
  const scale = Math.min(difficulty, (periodMs * 0.47) / windows[2])
  const distance = Math.abs(deltaMs)
  return distance <= windows[0] * scale
    ? 'Perfect'
    : distance <= windows[1] * scale
      ? 'Good'
      : distance <= windows[2] * scale
        ? 'OK'
        : 'Miss'
}
export function mix(seed: number, d: number) {
  return (Math.imul(seed ^ (d + 1), 1664525) + 1013904223) >>> 0
}

export type Action = { d: number; beat: number; rating: Rating; long: boolean; offset: number }
export type Fractal = {
  id: number
  parent: number | null
  depth: number
  seed: number
  axis: number
  energy: number
  children: (number | null)[]
  history: Action[]
  motif: string
}
function node(id: number, parent: Fractal | null, axis: number, seed: number): Fractal {
  return {
    id,
    parent: parent?.id ?? null,
    depth: parent ? parent.depth + 1 : 0,
    seed,
    axis,
    energy: 0,
    children: Array(6).fill(null),
    history: [],
    motif: '',
  }
}

export function pattern(history: Action[]) {
  const seq = history
    .filter((a) => a.rating !== 'Miss')
    .slice(-6)
    .map((a) => a.d)
  const n = seq.length
  if (new Set(seq).size === 6) return 'Rosace'
  if (n < 3) return ''
  const [a, b, c] = seq.slice(-3)
  if (a === c && Math.abs(a - b) === 3) return 'Symétrie'
  if (a === c && b === a) return 'Couronne'
  if ([1, 5].includes((b - a + 6) % 6) && (b - a + 6) % 6 === (c - b + 6) % 6) return 'Spirale'
  return ''
}

export class Game {
  mode: Mode
  nodes: Fractal[]
  active = 0
  score = 0
  combo = 0
  bestCombo = 0
  flow = 0
  discoveries: string[] = []
  errors = 0
  lastBeat = -100
  lastSlot = -100
  hits = 0
  attempts = 0
  constructor(mode: Mode, seed: number) {
    this.mode = mode
    this.nodes = [node(0, null, -1, seed)]
  }
  get root() {
    return this.nodes[this.active]
  }
  child(d: number) {
    const id = this.root.children[d]
    return id == null ? undefined : this.nodes[id]
  }
  get level() {
    return Math.min(4, Math.floor(this.flow / 20))
  }
  get multiplier() {
    return 1 + Math.min(7, Math.floor(this.combo / 4) + Math.floor(this.level / 2))
  }
  get subdivisions() {
    return this.root.depth >= 1 && this.level >= 2 && this.errors === 0 ? 2 : 1
  }
  get world() {
    return worlds[this.root.depth % worlds.length]
  }
  // Two compatible sectors stay lit until the target beat passes.
  guides(target: number) {
    const first = mix(this.root.seed, target) % 6
    return this.errors >= 2 || this.attempts < 1 ? [first] : [first, (first + 2 + (target % 2)) % 6]
  }
  strike(d: number, beat: number, bpm: number, freePass: boolean) {
    const unit = 1 / this.subdivisions
    const slot = Math.round(beat / unit) * unit
    if (beat - this.lastBeat < unit * 0.46 || slot === this.lastSlot) return
    const offset = Math.round(((beat - slot) * 60000) / bpm)
    const result = judge(offset, unit * 60000, 1 - Math.min(this.root.depth * 0.035, 0.18))
    const rating = this.mode === 'Freestyle' ? 'Libre' : freePass && result === 'Miss' ? 'OK' : result
    const action: Action = { d, beat, rating, offset, long: false }
    const root = this.root
    const previous = root.history.at(-1)
    this.lastBeat = beat
    this.lastSlot = slot
    this.attempts++
    root.history.push(action)
    if (rating === 'Miss') {
      this.errors++
      this.flow = Math.max(0, this.flow - 7)
      this.combo = 0
      return action
    }
    const weight = { Perfect: 1, Good: 0.75, OK: 0.44, Libre: 0.85 }[rating]
    this.errors = Math.max(0, this.errors - 1)
    this.combo++
    this.bestCombo = Math.max(this.combo, this.bestCombo)
    this.hits++
    let branch = this.child(d)
    if (!branch) {
      branch = node(this.nodes.length, root, d, mix(root.seed, d + root.history.length * 6))
      this.nodes.push(branch)
      root.children[d] = branch.id
    }
    branch.energy = clamp(branch.energy + 1, 6)
    const motif = pattern(root.history.slice(-12))
    const discovery = motif && !this.discoveries.includes(motif)
    if (motif) root.motif = motif
    if (discovery) this.discoveries.push(motif)
    const variety = previous?.d !== d
    const regular = previous && Math.abs(beat - previous.beat - 1) < 0.18
    this.flow = clamp(
      this.flow + weight * 8 + (variety ? 3 : 0) + (regular ? 2 : 0) + (discovery ? 5 : 0),
      100,
    )
    if (this.mode === 'Journey') {
      const guided = this.guides(Math.round(beat)).includes(d)
      const diversity = root.children.filter((i) => i !== null).length
      const bonus = 100 + diversity * 5 + root.depth * 12 + (guided ? 25 : 0) + (discovery ? 75 : 0)
      this.score += Math.round(weight * bonus * this.multiplier * (variety ? 1 : 0.72))
    }
    return action
  }
  extend(action: Action) {
    const branch = this.child(action.d)
    if (action.long || !branch || action.rating === 'Miss') return false
    action.long = true
    branch.energy = clamp(branch.energy + 1, 6)
    this.flow = clamp(this.flow + 4, 100)
    if (this.mode === 'Journey') this.score += 25 * this.multiplier
    return true
  }
  enter(d: number) {
    const dest = this.child(d)
    if (!dest || dest.energy < 3) return false
    this.active = dest.id
    if (this.mode === 'Journey') this.score += 500 * this.multiplier
    this.flow = Math.max(0, this.flow - 12)
    return true
  }
}
