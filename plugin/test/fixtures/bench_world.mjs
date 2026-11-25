/*
 * 测试用中文世界，只通过种子公开接口提供走动、菜单和三档关口。
 */
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'

const states = new Map()
const ids = new Map()
function save(seed, place, menu = '') {
  const key = JSON.stringify([seed, place, menu])
  if (!ids.has(key)) {
    const id = randomUUID()
    ids.set(key, id)
    states.set(id, { seed, place, menu })
  }
  return ids.get(key)
}

const gate = { id: 'cross', kind: 'pick', label: '翻过堤坝', outcomes: [
  { id: 'clear', label: '翻了过去' },
  { id: 'slow', label: '踩滑后爬上去' },
  { id: 'short', label: '滑回坡下' },
] }
const cancel = { id: 'back', kind: 'cancel', label: '取消' }
const position = place => ({
  stage: { id: place === 'village' ? 'opening' : 'river', name: place === 'village' ? '村口' : '过河' },
  ending: place === 'far' ? { id: 'crossed', name: '抵达对岸' } : null,
})
const choices = ({ place, menu }) => {
  if (menu === 'gate') return { mode: 'menu', choices: [gate, { id: 'ask', kind: 'pick', label: '问守堤人水势如何' }, cancel] }
  if (place === 'village') return { mode: 'walk', choices: [{ id: 'bank', kind: 'go', label: '去堤坝' }] }
  if (place === 'bank') return { mode: 'walk', choices: [{ id: 'open', kind: 'open', label: '打开堤坝菜单' }] }
  return { mode: 'walk', choices: [] }
}

function respond({ op, seed, state, choice, ...rest }) {
  if (op === 'new') return { state: save(seed, 'village'), position: position('village') }
  if (op === 'rules') return { rules: [] }
  if (op === 'map') return {
    start: 'village', places: [
      { id: 'village', name: '村口', area: '河湾' },
      { id: 'bank', name: '堤坝', area: '河湾' },
      { id: 'far', name: '对岸', area: '河湾' },
    ], ways: [],
  }
  const pos = states.get(state)
  if (!pos) return { error: '状态不在这个进程里' }
  const screen = choices(pos)
  if (op === 'choices') return { ...screen, position: position(pos.place) }
  const selected = screen.choices.find(row => row.id === choice)
  if (op !== 'choose' || !selected) return { error: '没有这个选项' }
  if ('outcome' in rest) {
    if (!selected.outcomes) return { error: '不支持指定结果', code: 'outcome_unsupported' }
    if (!selected.outcomes.some(row => row.id === rest.outcome)) return { error: '结果不存在', code: 'unknown_outcome' }
  }
  const result = (place, menu, text, changes = [], step = false) =>
    ({ state: save(pos.seed, place, menu), step, text, changes, position: position(place) })
  if (choice === 'bank') return result('bank', '', '你走到了堤坝。', ['来到堤坝'], true)
  if (choice === 'open') return result('bank', 'gate', '守堤人在等涨水。')
  if (choice === 'back') return result('bank', '', '你关上菜单。')
  if (choice === 'ask') return { ...result('bank', '', '守堤人说天黑后水会涨。', ['知道天黑后会涨水'], true),
    said: '{ask: at(item:water, ?)}', replies: [] }
  const outcome = rest.outcome ?? 'clear'
  const descriptions = { clear: '你翻过堤坝。', slow: '你踩滑了，抓住石头才爬上去。', short: '你滑回了坡下。' }
  return { ...result(outcome === 'short' ? 'bank' : 'far', '', descriptions[outcome], [
    { clear: '到了对岸', slow: '到了对岸，鞋湿了', short: '留在堤坝，鞋湿了' }[outcome],
  ], true), outcome }
}

for await (const line of createInterface({ input: process.stdin })) {
  console.log(JSON.stringify(respond(JSON.parse(line))))
}
