import { Effects, type Effect } from './effects'
import { clamp } from './game.ts'

export type Track = {
  files: { buffer: AudioBuffer; name: string }[]
  variation: number
  volume: number
  on: boolean
  player?: AudioBufferSourceNode
  level?: GainNode
  filter?: BiquadFilterNode
  pan?: StereoPannerNode
}

const now = () => performance.now() / 1000
// Only the title animation uses wall time. The game follows the audio context.
export class Transport {
  private ctx?: AudioContext
  private master?: GainNode
  private effects?: Effects
  private effectLevel = .8
  private analyser?: AnalyserNode
  private data = new Uint8Array(128)
  private reference = now()
  private elapsed = 0
  private beatOrigin = 0
  private trackOrigin = 0
  onInterruption?: () => void
  private tempo = 128
  private running = false
  private spectrum = [0, 0]
  private get clock() {
    return this.ctx ? this.ctx.currentTime : now()
  }
  tracks: Track[] = Array.from({ length: 7 }, (_, i) => ({
    files: [],
    variation: 0,
    volume: 0.74,
    on: i === 0,
  }))
  get seconds() {
    return this.elapsed + (this.running ? this.clock - this.reference : 0)
  }
  get beat() {
    return this.beatOrigin + (this.seconds * this.tempo) / 60
  }
  get bpm() {
    return this.tempo
  }
  get loaded() {
    return this.tracks.some((s) => s.files.length)
  }
  get paused() {
    return !this.running
  }
  setBpm(bpm: number) {
    this.beatOrigin = this.beat - (this.seconds * bpm) / 60
    this.tempo = bpm
  }
  setVolume(amount: number) {
    if (this.master) this.master.gain.setTargetAtTime(amount, this.clock, 0.018)
  }
  setEffects(value: number) {
    this.effectLevel = value
    if (this.effects) this.effects.volume = value
  }
  async prepare() {
    await this.unlock()
    this.effects ??= new Effects(this.ctx!, this.master!)
    this.effects.volume = this.effectLevel
    await this.effects.load()
  }
  effect(event: Effect) {
    if (this.running) this.effects?.play(event)
  }
  private unlock() {
    if (!this.ctx) {
      const seconds = this.seconds
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
      this.elapsed = seconds
      this.reference = this.clock
      this.ctx.addEventListener('statechange', () => {
        if (this.running && this.ctx?.state !== 'running') this.onInterruption?.()
      })
      this.master = this.ctx.createGain()
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 256
      this.master.connect(this.analyser).connect(this.ctx.destination)
      this.tracks.forEach((s, i) => {
        s.level = this.ctx!.createGain()
        s.filter = this.ctx!.createBiquadFilter()
        s.filter.type = 'lowpass'
        s.filter.frequency.value = 18500
        s.pan = this.ctx!.createStereoPanner()
        s.pan.pan.value = i === 0 ? 0 : Math.sin(((i - 1) * Math.PI) / 3) * 0.28
        s.filter.connect(s.pan).connect(s.level).connect(this.master!)
      })
    }
    return this.ctx.resume()
  }
  async load(i: number, files: File[]) {
    await this.unlock()
    const buffers = await Promise.all(
      files.map(async (file) => ({
        name: file.name,
        buffer: await this.ctx!.decodeAudioData(await file.arrayBuffer()),
      })),
    )
    const s = this.tracks[i]
    s.files = buffers
    s.variation = 0
    s.on = i === 0
    this.trackOrigin = this.seconds
    this.beatOrigin = (-this.trackOrigin * this.tempo) / 60
  }
  clear(i: number) {
    const s = this.tracks[i]
    s.files = []
    s.variation = 0
  }
  private play(s: Track, at: number) {
    if (!this.ctx || !s.files.length) return
    const src = this.ctx.createBufferSource()
    src.buffer = s.files[s.variation].buffer
    src.loop = true
    src.connect(s.filter!)
    // Keep playback position in seconds. Tempo edits only change the judge's grid.
    const position = this.elapsed - this.trackOrigin + (at - this.reference)
    const offset = Math.max(0, position) % src.buffer.duration
    src.start(at, offset)
    s.player = src
  }
  pause() {
    if (!this.running) return
    this.elapsed = Math.max(this.elapsed, this.seconds)
    this.running = false
    this.effects?.stop()
    for (const s of this.tracks) {
      s.player?.stop()
      s.player?.disconnect()
      s.player = undefined
    }
  }
  async resume(volume: number) {
    if (this.running) return
    const hasMusic = this.tracks.some(s => s.files.length && s.on && s.volume > 0)
    if (!this.ctx || volume <= 0 || (!hasMusic && this.effectLevel <= 0)) {
      throw new Error('Augmentez le volume général et celui des bruitages ou activez une piste.')
    }
    await this.unlock()
    if (this.ctx.state !== 'running' || document.hidden) {
      throw new Error('Autorisez la lecture audio puis réessayez.')
    }
    this.reference = this.clock + 0.04
    this.running = true
    this.setVolume(volume)
    for (const s of this.tracks) {
      if (!s.level) continue
      s.level.gain.cancelScheduledValues(this.clock)
      s.level.gain.value = 0
      s.level.gain.setTargetAtTime(s.on ? s.volume : 0, this.reference, 0.013)
      this.play(s, this.reference)
    }
  }
  react(d: number, energy: number, flow: number) {
    if (!this.ctx) return
    const s = this.tracks[d + 1]
    const t = this.clock
    const next = Math.ceil(this.beat * 4) / 4
    const at = Math.max(t, this.reference + ((next - this.beatOrigin) * 60) / this.tempo - this.elapsed)
    if (s.files.length) {
      s.on = true
      const variant = (energy - 1) % s.files.length
      if (s.variation !== variant) {
        s.variation = variant
        s.player?.stop(at)
        this.play(s, at)
      }
      const g = s.level!.gain
      g.cancelScheduledValues(t)
      g.setTargetAtTime(s.volume, at, 0.019)
      g.setTargetAtTime(s.volume * (0.49 + flow * 0.004), at + 0.24, 0.25)
      s.filter!.frequency.setTargetAtTime(4200 + energy * 2200, at, 0.05)
    }
    // A single imported backing loop also responds if the six stems are empty.
    const base = this.tracks[0]
    if (base.files.length) {
      const f = base.filter!.frequency
      f.cancelScheduledValues(t)
      f.setTargetAtTime(1700 + 1900 * d, t, 0.018)
      f.setTargetAtTime(18500, t + 0.1, 0.12)
    }
  }
  modulate(amount: number) {
    if (!this.ctx) return
    for (const s of this.tracks) {
      const f = s.filter!.frequency
      f.cancelScheduledValues(this.clock)
      f.setTargetAtTime(18500 - 16000 * clamp(amount), this.clock, 0.06)
    }
  }
  meterPath() {
    // Read the same analyser frame as the sculpture, after the master gain.
    let path = ''
    for (const [i, bin] of [0, 1, 3, 6, 12, 24].entries()) {
      const height = 1 + Math.round((this.data[bin] / 255) * 9)
      path += 'M' + (2 + 4*i) + ' ' + (12-height) + 'v' + (height*2)
    }
    return path
  }
  bands() {
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this.data)
      this.spectrum[0] = (this.data[0] + this.data[1]) / 510
      this.spectrum[1] = (this.data[12] + this.data[25] + this.data[36]) / 765
    } else this.spectrum.fill(0)
    return this.spectrum
  }
}
