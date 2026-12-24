import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.GAME_URL || 'http://127.0.0.1:3000/'
const errors = []
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text())
})
page.setDefaultTimeout(15000)
const session = await page.context().newCDPSession(page)
const game = () => page.evaluate(() => JSON.parse(localStorage.getItem('infinite-beat.v1')).game)
const button = (name) => page.getByRole('button', { name, exact: true }).click()
const rest = () => page.waitForTimeout(510)
const key = async (name, delay = 0) => {
  await page.keyboard.press(name, { delay })
  await rest()
}
async function swipe(d, hold = 0) {
  const pos = (x, y) => [{ x, y }]
  const a = (d * Math.PI) / 3
  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  await touch('touchStart', pos(195, 422))
  await touch('touchMove', pos(195 + 65 * Math.sin(a), 422 - 65 * Math.cos(a)))
  await page.waitForTimeout(hold)
  await touch('touchEnd', [])
  await rest()
}
// A data-only fixture: 1 second of silence, no recorded or synthesized sounds.
function silence() {
  const b = Buffer.alloc(16044)
  b.write('RIFF')
  b.writeUInt32LE(16036, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(8000, 24)
  b.writeUInt32LE(16000, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(16000, 40)
  return { name: 'silence.wav', mimeType: 'audio/wav', buffer: b }
}
async function startMusic() {
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), button('Choisir ma musique')])
  await picker.setFiles(silence())
  await page.waitForSelector('body:not(.intro)')
  assert.equal(await page.evaluate(() => window.starts.length), 1)
}
try {
  await page.addInitScript(() => {
    window.changes = []
    const set = AudioParam.prototype.setTargetAtTime
    AudioParam.prototype.setTargetAtTime = function (...args) {
      window.changes.push(args[0])
      return set.apply(this, args)
    }
    const start = AudioBufferSourceNode.prototype.start
    window.starts = []
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.starts.push(args)
      window.lastPlayer = this
      return start.apply(this, args)
    }
  })
  assert.equal((await page.goto(url)).status(), 200)
  await page.waitForSelector('#dots circle')
  assert.equal(await page.locator('#dots circle').count(), 6)
  assert.equal(await page.locator('#world').textContent(), 'Origin')
  await key('1')
  assert.equal((await game()).attempts, 0)
  await page.locator('#song').setInputFiles({name:'invalid.mp3',mimeType:'audio/mpeg',buffer:Buffer.alloc(10)})
  await page.waitForSelector('#audioStatus.error')
  assert.equal(await page.evaluate(() => window.starts.length), 0)
  await startMusic()
  console.log('OK · audio required, invalid file recovery and immediate playback scheduling')
  await page.touchscreen.tap(200, 400)
  assert.equal((await game()).attempts, 0)
  await button('Réglages')
  await page.check('#setting-freePass')
  await page.selectOption('#quality', { index: 0 })
  await button('Reprendre')
  for (let d = 0; d < 6; d++) {
    await swipe(d)
    const saved = await game()
    assert.equal(saved.nodes[0].history.at(-1)?.d, d)
    assert.equal(saved.nodes[0].children[d], d + 1)
  }
  const first = await game()
  assert.equal(first.combo, 6)
  assert.ok(first.score > 0 && first.flow > 0)
  console.log('OK · touch directions, dead zone, score and flow')
  await page.keyboard.press('Space')
  await page.waitForSelector('dialog[open]')
  await key('1')
  assert.equal((await game()).attempts, 6)
  await page.keyboard.press('Space')
  await page.waitForSelector('dialog', { state: 'hidden' })
  await page.reload()
  await startMusic()
  await page.waitForSelector('#dots circle')
  assert.equal((await game()).score, first.score)
  await swipe(0, 480)
  await swipe(0, 800)
  await page.waitForFunction(() => document.querySelector('#world').textContent === 'Bloom')
  assert.equal((await game()).active, 1)
  assert.equal(await page.evaluate(() => window.starts.length), 1)
  assert.ok(await page.evaluate(() => window.lastPlayer.loop &&
    window.lastPlayer.context.state === 'running' &&
    window.lastPlayer.context.currentTime > window.lastPlayer.buffer.duration))
  console.log('OK · pause, persistence, touch hold, Bloom and continuous audio looping')
  await page.setViewportSize({ width: 1100, height: 720 })
  await page.mouse.move(550, 360)
  await page.mouse.down()
  await page.mouse.move(550, 430)
  await page.mouse.up()
  await rest()
  assert.equal((await game()).nodes[1].history.at(-1).d, 3)
  await key('4', 480)
  await key('4', 775)
  await page.waitForFunction(() => document.querySelector('#world').textContent === 'Crystal')
  assert.equal(await page.evaluate(() => window.starts.length), 1)
  console.log('OK · mouse, keyboard and second portal without restarting the track')
  await button('Pause')
  await button('Changer de mode')
  await button('Commencer · Freestyle')
  await key('2')
  assert.equal((await game()).score, 0)
  assert.equal((await game()).hits, 1)
  await button('Musique et tempo')
  await button('Retirer · Base')
  await button('Reprendre')
  await page.waitForSelector('#panel .error')
  await page.locator('#panel input[type=file]').nth(0).setInputFiles(silence())
  await page.waitForSelector('[aria-label="Retirer · Base"]')
  await page.locator('#panel input[type=file]').nth(1).setInputFiles(silence())
  await page.waitForSelector('[aria-label="Retirer · Mélodie"]')
  await page.evaluate(() => window.starts.length = 0)
  await button('Reprendre')
  await rest()
  await page.evaluate(() => (window.changes.length = 0))
  await key('1')
  const { changes, starts } = await page.evaluate(() => ({
    changes: window.changes,
    starts: window.starts,
  }))
  assert.equal(starts.length, 2)
  assert.equal(starts[0][0], starts[1][0])
  assert.ok(changes.includes(0.74) && changes.includes(1700))
  console.log('OK · Freestyle, silent WAV decode, synchronized starts, gain and filter automation')
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
