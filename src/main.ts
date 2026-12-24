import './style.css'
import { Game, clamp, families, flows, step, type Action } from './game.ts'
import { Scene } from './scene'
import { Transport } from './audio'
import { bindInput } from './input'
import { restore, save } from './save'
import { setupMenu } from './menu'
import { setupLaunch } from './launch'

const el = (id: string) => document.getElementById(id)!
const initial = restore()
let game = initial.game,
  record = initial.record
const prefs = initial.settings
const clock = new Transport()
const canvas = el('play') as HTMLCanvasElement
function createView() {
  try {
    return new Scene(canvas, prefs)
  } catch (e) {
    el('audioStatus').textContent = 'Activez WebGL 2 ou ouvrez le jeu dans un navigateur compatible.'
    el('begin').hidden = true
    throw e
  }
}
const view = createView()
let quality = prefs.quality
let hintUntil = 0,
  hint = '',
  lastCue = -1
const dots = Array.from({ length: 6 }, (_, d) => {
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  circle.setAttribute('cx', String(16 * Math.sin(d * step)))
  circle.setAttribute('cy', String(-16 * Math.cos(d * step)))
  circle.setAttribute('r', '2.65')
  el('dots').append(circle)
  return circle
})
function store() {
  record = Math.max(record, game.score)
  return save(game, prefs, record)
}
function apply() {
  if (quality !== prefs.quality) {
    view.configure()
    quality = prefs.quality
  }
  clock.setBpm(prefs.bpm)
  clock.setVolume(prefs.master)
  clock.setEffects(prefs.effects)
  el('bpm').textContent = String(prefs.bpm)
  for (const key of ['contrast', 'left', 'reduced'] as const)
    document.body.classList.toggle(key, prefs[key])
  store()
}
function hud() {
  el('depth').textContent = String(game.root.depth + 1).padStart(2, '0')
  el('world').textContent = game.world.name
  el('stage').textContent = flows[game.level]
  el('scoreTitle').textContent = game.mode === 'Journey' ? 'Score' : 'Freestyle'
  el('score').textContent =
    game.mode === 'Journey' ? String(game.score).padStart(6, '0') : String(game.hits)
  el('combo').textContent = String(game.combo)
  el('multiplier').textContent = '×' + game.multiplier
  el('comboBlock').style.visibility = game.mode === 'Journey' ? 'visible' : 'hidden'
  Array.from(el('flow').children).forEach((item, i) => {
    const fill = clamp(game.flow / 20 - i)
    ;(item as HTMLElement).style.setProperty('--fill', fill * 100 + '%')
  })
}
function notify(bold: string, detail: string, secs = 1.1) {
  const title = document.createElement('b')
  title.textContent = bold
  el('feedback').replaceChildren(title, detail)
  hintUntil = clock.seconds + secs
  hint = ''
  el('prompt').style.opacity = '0'
  el('feedback').style.opacity = '1'
}
function guide() {
  if (clock.seconds < hintUntil) return
  const root = game.root
  const mature = root.children.some((_, d) => (game.child(d)?.energy ?? 0) >= 3)
  const text = view.busy
    ? ''
    : mature
      ? 'Maintenez vers un anneau'
      : !root.history.length
        ? 'Glissez en rythme'
        : game.hits === 0
          ? 'Glissez quand le cœur pulse'
          : root.history.length < 6
            ? 'Renforcez la même branche'
            : ''
  if (text !== hint || el('feedback').style.opacity === '1') {
    el('feedback').style.opacity = '0'
    el('prompt').style.opacity = text ? '1' : '0'
    el('prompt').querySelector('span')!.textContent = text
    hint = text
  }
}
function vibrate(ms: number) {
  if (prefs.haptics && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms)
}
const input = bindInput(canvas, view.finger, {
  enabled: () => !clock.paused && !view.busy,
  mature: (d) => (game.child(d)?.energy ?? 0) >= 3,
  hit(d, lag) {
    const fresh = !game.child(d)
    const previous = game.discoveries.length
    const action = game.strike(
      d,
      clock.beat - ((prefs.latency + lag) * clock.bpm) / 60000,
      clock.bpm,
      prefs.freePass,
    )
    if (!action) return
    clock.effect(action.rating === 'Miss' ? 'miss' : d)
    view.strike(d, clock.seconds, action.rating, fresh)
    if (action.rating !== 'Miss') {
      clock.react(d, game.child(d)!.energy, game.flow)
      vibrate(action.rating === 'Perfect' ? 18 : 9)
    }
    const label = action.rating === 'Libre' ? families[d] : action.rating
    const ms = (action.offset > 0 ? '+' : '') + action.offset + ' ms'
    const detail = action.rating === 'Libre' ? 'Déploiement' : families[d] + ' · ' + ms
    if (game.discoveries.length > previous) notify(game.root.motif, label)
    else notify(label, detail)
    hud()
    store()
    return action
  },
  extend(a: Action) {
    if (game.extend(a)) {
      clock.effect('extend')
      notify(families[a.d], game.child(a.d)!.energy >= 3 ? 'Passage ouvert' : 'Branche renforcée')
      hud()
      store()
    }
  },
  enter(d) {
    clock.effect('enter')
    view.enter(d, clock.seconds, clock.bpm, game)
    vibrate(26)
    notify('Passage', families[d], 0.7)
  },
  rotate(angle) {
    clock.effect('rotate')
    view.orbit += angle
    notify('Rotation', Math.round((angle * 180) / Math.PI) + '°')
  },
  filter: (amount) => clock.modulate(amount),
})
let intro = true
async function resume() {
  game.lastBeat = game.lastSlot = -100
  await clock.resume(prefs.master)
  canvas.focus({ preventScroll: true })
}
setupLaunch(clock, async () => {
  if (!prefs.master || !prefs.effects) {
    prefs.master ||= .74
    prefs.effects ||= .8
    apply()
  }
  await resume()
  intro = false
})
setupMenu(clock, prefs, {
  capture: () => view.capture(),
  game: () => game,
  record: () => record,
  apply,
  save: store,
  pause() {
    input.cancel()
    clock.pause()
    store()
  },
  resume,
  restart(mode) {
    game = new Game(mode, crypto.getRandomValues(new Uint32Array(1))[0])
    view.reset()
    hintUntil = 0
    hint = ''
    for (const [i, s] of clock.tracks.entries()) {
      s.on = i === 0
      s.variation = 0
    }
    hud()
    store()
  },
})
function entered() {
  notify(game.world.name, 'Profondeur ' + (game.root.depth + 1))
  hud()
  store()
}
const meter = document.querySelector('#audio path')!
let lastMeter = -1
function tick() {
  if (intro) {
    const time = performance.now() / 1000
    view.frameAt(game, time, time * prefs.bpm / 60, [0, 0], entered)
  } else if (!clock.paused) {
    input.update()
    const beat = clock.beat
    const cue = (Math.floor(beat) + 6) % 6
    if (lastCue !== cue) {
      dots.forEach((dot, i) => dot.classList.toggle('lit', i <= cue))
      lastCue = cue
    }
    view.frameAt(game, clock.seconds, beat, clock.bands(), entered)
    if (clock.seconds - lastMeter > .06) {
      meter.setAttribute('d', clock.meterPath())
      lastMeter = clock.seconds
    }
    guide()
  }
  requestAnimationFrame(tick)
}
window.addEventListener('pagehide', store)
apply()
hud()
tick()
