import { Game } from './game.ts'
import type { VisualOptions } from './scene'

export const defaults = {
  bpm: 128,
  latency: 0,
  master: 0.74,
  effects: 0.8,
  haptics: true,
  freePass: false,
  left: false,
  quality: 1,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  dim: false,
  strong: false,
  contrast: false,
} satisfies VisualOptions & Record<string, number | boolean>
export type Settings = typeof defaults
const key = 'infinite-beat.v1'

export function restore() {
  let settings = { ...defaults }
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (data?.settings) Object.assign(settings, data.settings)
    if (data?.game?.nodes?.[data.game.active]) {
      const game = Object.assign(new Game('Journey', 0), data.game) as Game
      game.lastBeat = game.lastSlot = -100
      return { game, settings, record: Number(data.record) || 0 }
    }
  } catch {
    /* Private browsing may disable storage. */
  }
  return { game: new Game('Journey', crypto.getRandomValues(new Uint32Array(1))[0]), settings, record: 0 }
}
export function save(game: Game, settings: Settings, record: number) {
  try {
    localStorage.setItem(key, JSON.stringify({ game, settings, record }))
    return true
  } catch {
    return false
  }
}
