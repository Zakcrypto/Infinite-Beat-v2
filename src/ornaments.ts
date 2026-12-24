import { step } from './game.ts'

// A static, dithered nebula lives behind WebGL to keep fill rate low on mobile.
export function atmosphere(canvas: HTMLCanvasElement) {
  const scale = Math.min(1, 1400 / innerWidth)
  const w = (canvas.width = innerWidth * scale),
    h = (canvas.height = innerHeight * scale)
  const ctx = canvas.getContext('2d')!
  let seed = 412
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pixels = ctx.createImageData(w, h)
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 255
    pixels.data[i + 3] = random() * 6
  }
  ctx.putImageData(pixels, 0, 0)
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 220; i++) {
    const x = random() * w,
      y = random() * h,
      s = random() * Math.min(w, h) * 0.18
    const grad = ctx.createRadialGradient(x, y, 0, x, y, s)
    grad.addColorStop(0, 'rgba(65,100,122,.026)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grad
    ctx.fillRect(x - s, y - s, 2 * s, 2 * s)
  }
  for (let i = 0; i < (w * h) / 4100; i++) {
    const x = random() * w,
      y = random() * h
    const r = random() ** 4 * 1.04 + 0.28
    ctx.fillStyle = 'rgba(252,193,113,' + (0.13 + random() * 0.65) + ')'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    if (r > 1) {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 6)
      grad.addColorStop(0, 'rgba(249,161,80,.22)')
      grad.addColorStop(1, 'rgba(249,161,80,0)')
      ctx.fillStyle = grad
      ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12)
    }
  }
}

export function dialCanvas(cut: boolean) {
  const dial = document.createElement('canvas')
  dial.width = dial.height = 1536
  const c = dial.getContext('2d')!
  c.translate(768, 768)
  function ink(alpha: number, width = 1.5) {
    c.strokeStyle = 'rgba(231,182,117,' + alpha + ')'
    c.fillStyle = c.strokeStyle
    c.lineWidth = width
  }
  function line(a: number, b: number, x: number, y: number) {
    c.beginPath()
    c.moveTo(a, b)
    c.lineTo(x, y)
    c.stroke()
  }
  function ring(r: number, alpha: number, width = 1.5) {
    ink(alpha, width)
    c.beginPath()
    c.arc(0, 0, r, 0, 2 * Math.PI)
    c.stroke()
  }
  function diamond(y: number, w: number, h: number, fill = false) {
    c.beginPath()
    c.moveTo(0, y - h)
    c.lineTo(w, y)
    c.lineTo(0, y + h)
    c.lineTo(-w, y)
    c.closePath()
    if (fill) c.fill()
    else c.stroke()
  }
  ring(572, 0.31, 1.8)
  ring(594, 0.28)
  ring(646, 0.37, 1.7)
  ring(666, 0.18)
  for (let i = 0; i < 180; i++) {
    c.rotate(step / 30)
    ink(i % 5 === 0 ? 0.73 : 0.45, i % 5 === 0 ? 2.8 : 1.75)
    if (i % 15) line(0, 604, 0, i % 5 === 0 ? 628 : 615)
  }
  for (let i = 0; i < 6; i++) {
    c.rotate(step)
    ink(0.59, 1.55)
    line(0, 553, 0, 636)
    line(0, 687, 0, 727)
    diamond(661, 12, 25)
    ink(0.96)
    diamond(661, 5, 12, true)
    ink(0.76)
    diamond(731, 3, 6, true)
    c.rotate(step / 2)
    ink(0.46)
    line(0, 456, 0, 587)
    line(0, 629, 0, 684)
    ink(0.75, 2)
    diamond(608, 9, 16)
    diamond(608, 3, 6, true)
    ink(0.44)
    line(-26, 646, 26, 646)
    c.rotate(-step / 2)
  }
  if (cut) {
    c.globalCompositeOperation = 'destination-in'
    const mask = c.createLinearGradient(0, -768, 0, 768)
    for (const [x, a] of [
      [0, 0],
      [0.125, 0],
      [0.17, 1],
      [0.82, 1],
      [0.876, 0],
      [1, 0],
    ])
      mask.addColorStop(x, 'rgba(255,255,255,' + a + ')')
    c.fillStyle = mask
    c.fillRect(-768, -768, 1536, 1536)
  }
  return dial
}
