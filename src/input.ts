import { clamp, direction, step, type Action } from './game.ts'

type Finger = { d: number; x: number; y: number; power: number; turn: number; down: boolean }
type Gesture = {
  id: number
  x: number
  y: number
  angle: number
  time: number
  axis: number
  action?: Action
  extended: boolean
  turned: boolean
  distance: number
  ready: boolean
}
type Controls = {
  enabled: () => boolean
  mature: (d: number) => boolean
  hit: (d: number, lag: number) => Action | undefined
  extend: (a: Action) => void
  enter: (d: number) => void
  rotate: (angle: number) => void
  filter: (p: number) => void
}

export function bindInput(canvas: HTMLCanvasElement, finger: Finger, controls: Controls) {
  let active: Gesture | undefined
  const size = () => Math.min(innerWidth, innerHeight)
  const threshold = () => Math.max(17, Math.min(40, size() * 0.052))
  const hold = () => (active ? performance.now() - active.time : 0)
  function start(id: number, x: number, y: number) {
    const angle = Math.atan2(y - innerHeight / 2, x - innerWidth / 2)
    active = {
      id,
      x,
      y,
      angle,
      time: performance.now(),
      axis: -1,
      turned: false,
      extended: false,
      distance: 0,
      ready: false,
    }
    finger.down = true
  }
  function commit(d: number, time: number) {
    if (!active) return
    active.axis = d
    active.ready = controls.mature(d)
    active.action = controls.hit(d, clamp(performance.now() - time, 120))
  }
  function update() {
    if (!active || active.turned || !controls.enabled()) return
    const a = active
    const duration = hold()
    if (a.axis < 0) return
    if (!a.extended && (a.distance >= size() * 0.245 || duration >= 420)) {
      if (a.action) controls.extend(a.action)
      a.extended = true
      controls.filter(0.48)
    }
    if (a.ready && duration >= 670 && finger.d === a.axis && finger.power > 0.35) {
      const d = a.axis
      cancel()
      controls.enter(d)
    }
  }
  function cancel() {
    if (active && (active.extended || active.turned)) controls.filter(0)
    active = undefined
    Object.assign(finger, { d: -1, x: 0, y: 0, power: 0, turn: 0, down: false })
  }
  function finish() {
    update()
    if (active?.turned) controls.rotate(finger.turn)
    cancel()
  }
  function move(e: PointerEvent) {
    if (active?.id !== e.pointerId || !controls.enabled()) return
    const a = active
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y
    const distance = (a.distance = Math.hypot(dx, dy))
    const radius = Math.min(size() * 0.32, innerHeight * 0.26)
    const power = clamp(distance / (radius * 0.67))
    const len = clamp(distance / radius, 1.3)
    const angle = Math.atan2(e.clientY - innerHeight / 2, e.clientX - innerWidth / 2)
    const delta = angle - a.angle
    finger.turn -= Math.atan2(Math.sin(delta), Math.cos(delta))
    a.angle = angle
    const startRadius = Math.hypot(a.x - innerWidth / 2, a.y - innerHeight / 2)
    const endRadius = Math.hypot(e.clientX - innerWidth / 2, e.clientY - innerHeight / 2)
    const fromEdge = startRadius > radius * 0.72 && Math.abs(startRadius - endRadius) < radius * 0.38
    if (!a.turned && fromEdge && Math.abs(finger.turn) > 0.57 && distance > threshold()) {
      a.turned = true
      controls.filter(0.65)
    }
    if (!fromEdge) finger.turn = 0
    finger.d = distance < 6 ? -1 : direction(dx, dy)
    finger.x = (dx / Math.max(1, distance)) * len
    finger.y = (-dy / Math.max(1, distance)) * len
    finger.power = power
    if (distance >= threshold() && a.axis < 0 && !a.turned) commit(finger.d, e.timeStamp)
    update()
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (active || e.button !== 0 || !controls.enabled()) return
    canvas.setPointerCapture(e.pointerId)
    start(e.pointerId, e.clientX, e.clientY)
  })
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', (e) => {
    if (active?.id !== e.pointerId) return
    move(e)
    finish()
  })
  canvas.addEventListener('lostpointercapture', (e) => {
    if (active?.id === e.pointerId) cancel()
  })
  canvas.addEventListener('pointercancel', cancel)
  const keys = ['ArrowUp', 'ArrowRight', 'KeyD', 'ArrowDown', 'KeyA', 'ArrowLeft']
  function keyAxis(e: KeyboardEvent) {
    if (/^(Digit|Numpad)[1-6]$/.test(e.code)) return Number(e.code.at(-1)) - 1
    return keys.indexOf(e.code)
  }
  window.addEventListener('keydown', (e) => {
    const d = keyAxis(e)
    if (d === -1 || active || e.repeat || !controls.enabled() || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    start(-d - 1, 0, 0)
    Object.assign(finger, { x: Math.sin(d * step), y: Math.cos(d * step), d, power: 1 })
    commit(d, e.timeStamp)
  })
  window.addEventListener('keyup', (e) => {
    if (active && keyAxis(e) >= 0 && active.id === -keyAxis(e) - 1) finish()
  })
  return { cancel, update }
}
