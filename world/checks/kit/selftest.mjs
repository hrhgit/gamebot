/*
 * 自测共用工具能重放动作，并从同一局面展开自然和指定结果。
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { gameApi } from './public.mjs'
import { publishJSON } from './publish.mjs'
import { expand, openPosition, replayStart, routeActions, walk } from './routes.mjs'

const outcomes = [{ id: 'safe', label: '过去了' }, { id: 'wet', label: '沾了水' }]
const game = gameApi('.', ({ op, state, choice, outcome }) => {
  if (op === 'new') return { state: 'bank' }
  if (op === 'choices') return state === 'bank' ? { mode: 'walk',
    choices: [{ id: 'cross', kind: 'go', label: '渡河', outcomes }] } : { mode: 'walk', choices: [] }
  if (op === 'choose' && state === 'bank' && choice === 'cross') {
    const result = outcome ?? 'safe'
    return { state: result, step: true, outcome: result, text: result, changes: [] }
  }
  return { error: '没有这个选项' }
})
const opening = await openPosition(game, 1)
const forks = await expand(game, opening, opening.menu.choices[0])
assert.deepEqual(forks.map(row => row.position.state), ['safe', 'safe', 'wet'])
const route = await walk(game, opening, [{ choice: 'cross', outcome: 'wet' }])
assert.equal(route.position.state, 'wet')
const saved = { seed: 1, actions: routeActions(route.actions) }
assert.equal((await replayStart(game, '渡河', saved)).position.state, 'wet')
await assert.rejects(replayStart(game, '断路', { seed: 1, actions: [{ choice: 'lost' }] }), /第 1 \/ 1 步.*渡河/)
const directory = mkdtempSync(join(process.cwd(), '.publish-selftest-'))
try {
  const target = join(directory, 'published.json')
  const original = { menus: [{ id: '村口', options: [] }], events: [{ at: 0, text: null }] }
  publishJSON(target, original)
  const savedText = readFileSync(target, 'utf8')
  assert.deepEqual(JSON.parse(savedText), original)
  for (const value of [undefined, () => {}, Symbol('内容'), Infinity]) {
    assert.throws(() => publishJSON(target, { menus: [{ note: value }] }), /无损往返 JSON/)
    assert.equal(readFileSync(target, 'utf8'), savedText)
  }
  assert.deepEqual(readdirSync(directory), ['published.json'])
} finally {
  rmSync(directory, { recursive: true, force: true })
}
console.log('共用检查工具自测通过')
