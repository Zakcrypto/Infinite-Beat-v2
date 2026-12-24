// Existing CC0 foley, played once per physical action. See effects/CREDITS.md.
const files = import.meta.glob<string>('./effects/*.wav', {
  eager: true,
  query: '?url',
  import: 'default',
})
const controls = [
  'foley-glass-touch', 'foley-paper-slide', 'mechanical-shutter-light',
  'impact-deep-soft', 'mechanical-ratchet-light', 'swipe-fast-soft',
] as const
const events = {
  start: 'appear-flip-quick',
  miss: 'click-tap-soft',
  extend: 'mechanical-latch-light',
  rotate: 'mechanical-slider-light',
  enter: 'whoosh-slow-medium',
} as const

export type Effect = keyof typeof events | number

export class Effects {
  private buffers = new Map<string, AudioBuffer>()
  private playing = new Set<AudioBufferSourceNode>()
  private output: GainNode

  constructor(private context: AudioContext, master: GainNode) {
    this.output = context.createGain()
    this.output.connect(master)
  }

  async load() {
    await Promise.all([...controls, ...Object.values(events)].map(async name => {
      if (this.buffers.has(name)) return
      const response = await fetch(files['./effects/' + name + '.wav'])
      if (!response.ok) throw new Error('Bruitages indisponibles')
      this.buffers.set(name, await this.context.decodeAudioData(await response.arrayBuffer()))
    }))
  }

  set volume(value: number) {
    this.output.gain.value = value
  }

  play(event: Effect) {
    const name = typeof event === 'number' ? controls[event] : events[event]
    const buffer = this.buffers.get(name)
    if (!buffer || !this.output.gain.value) return
    const source = this.context.createBufferSource()
    const level = this.context.createGain()
    const pan = this.context.createStereoPanner()
    pan.pan.value = typeof event === 'number' ? 0.32 * Math.sin(event * Math.PI / 3) : 0
    // Compensate for softer paper, glass and air recordings.
    level.gain.value = typeof event === 'number' ? [2.4,2.4,1.3,1,1.6,2.2][event] :
      event === 'miss' ? .4 : 1.15
    source.buffer = buffer
    source.connect(level).connect(pan).connect(this.output)
    this.playing.add(source)
    source.onended = () => {
      this.playing.delete(source)
      source.disconnect()
      level.disconnect()
      pan.disconnect()
    }
    source.start()
  }

  stop() {
    for (const source of this.playing) source.stop()
    this.playing.clear()
  }
}
