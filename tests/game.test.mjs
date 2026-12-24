import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game, judge, direction, step } from '../src/game.ts'

test('six directions, all within ±29 degrees', () => {
  for (let d = 0; d < 6; d++)
    for (let deg = -29; deg <= 29; deg++) {
      const a = step * d + (deg * Math.PI) / 180
      assert.equal(direction(Math.sin(a), -Math.cos(a)), d)
    }
})
test('absolute precision windows, including exact boundaries', () => {
  for (const sign of [-1, 1])
    for (const [offset, label] of [
      [0, 'Perfect'],
      [50, 'Perfect'],
      [51, 'Good'],
      [110, 'Good'],
      [111, 'OK'],
      [170, 'OK'],
      [171, 'Miss'],
    ])
      assert.equal(judge(sign * offset, 480), label)
  assert.equal(judge(100, 200), 'Miss')
})
test('score, anti-spam, chain, level, miss and free pass', () => {
  const game = new Game('Journey', 1)
  assert.equal(game.strike(0, 0, 120, false).rating, 'Perfect')
  assert.equal(game.strike(1, 0.2, 120, false), undefined)
  for (let i = 1; i < 6; i++) game.strike(i, i, 120, false)
  assert.equal(game.combo, 6)
  assert.ok(game.multiplier > 1 && game.level >= 2)
  assert.ok(game.discoveries.includes('Rosace'))
  const score = game.score
  assert.equal(game.strike(0, 6.42, 120, false).rating, 'Miss')
  assert.equal(game.combo, 0)
  assert.equal(game.score, score)
  assert.equal(game.strike(1, 7.42, 120, true).rating, 'OK')
})
test('repeated exploration keeps parent links, changes biome and honors long gestures', () => {
  const g = new Game('Freestyle', 40)
  for (let i = 0; i < 1000; i++) {
    const d = i % 6
    const here = g.root
    const act = g.strike(d, 3 * i + 0.4, 135, false)
    assert.equal(act.rating, 'Libre')
    assert.ok(g.extend(act))
    assert.ok(!g.extend(act))
    assert.equal(g.enter(d), false)
    g.strike(d, 3 * i + 1.4, 135, false)
    const next = g.child(d)
    assert.equal(next.parent, here.id)
    const world = g.world
    assert.ok(g.enter(d))
    assert.equal(next, g.root)
    assert.equal(next.depth, i + 1)
    assert.notEqual(g.world, world)
  }
  assert.equal(g.score, 0)
  assert.equal(g.nodes.length, 1001)
})
test('seed and action order determine the graph', () => {
  const run = (order) => {
    const g = new Game('Freestyle', 24)
    order.forEach((d, i) => g.strike(d, i, 128, false))
    return g.nodes
  }
  assert.deepEqual(run([3, 5, 4]), run([3, 5, 4]))
  assert.notDeepEqual(run([3, 5, 4]), run([5, 3, 4]))
})
