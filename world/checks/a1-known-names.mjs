// 真走和逐层问话菜单审计。证据来自玩家读到的文字、场景和库存。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadAll } from '../engine/load.mjs'
import { openGame } from './kit/index.mjs'

const game = await openGame()
const { data } = await loadAll()
const talk = JSON.parse(readFileSync(new URL('../grammar/talk.json', import.meta.url), 'utf8'))
const termCounts = new Map(talk.templates.map(template => [`p:${template.id}`, template.terms.length]))
const concrete = /^(char|loc|place|item|secret|dread):/
const catalog = new Map()
function index(id, value) {
  const name = typeof value === 'string' ? value : value?.name
  if (!concrete.test(id) || !name || name === id) return
  if (!catalog.has(name)) catalog.set(name, new Set())
  catalog.get(name).add(id)
}
for (const table of [data.names, data.characters, data.locations, data.items]) {
  for (const [id, value] of Object.entries(table ?? {})) index(id, value)
}
for (const words of Object.values(talk.vocab)) {
  for (const { id, name } of Array.isArray(words) ? words : []) index(id, name)
}
const byInitial = new Map()
for (const name of [...catalog.keys()].sort((a, b) => b.length - a.length)) {
  if (!byInitial.has(name[0])) byInitial.set(name[0], [])
  byInitial.get(name[0]).push(name)
}

function collectText(evidence, text) {
  for (let offset = 0; offset < text.length;) {
    const name = byInitial.get(text[offset])?.find(word => text.startsWith(word, offset))
    if (name) for (const id of catalog.get(name)) evidence.add(id)
    offset += name?.length ?? 1
  }
}

const problems = new Set()
let menus = 0
let layers = 0
let words = 0
function read(evidence, state, text) {
  const view = game.view(state)
  for (const word of [text, view.description, view.place, ...view.exits.map(exit => exit.name)]) {
    collectText(evidence, word ?? '')
  }
  evidence.add(view.location)
  for (const { id, name } of [...view.people, ...view.items, ...view.inventory]) {
    evidence.add(id)
    collectText(evidence, name)
  }
  for (const fact of view.facts) {
    const secret = /^knows\(player, (secret:[^)]+)\)$/.exec(fact)
    if (secret) evidence.add(secret[1])
  }
  for (const choice of game.choices(state).choices) {
    if (!choice.engineId.startsWith('take:')) continue
    evidence.add(choice.engineId.slice(5))
    collectText(evidence, choice.label)
  }
}

function audit(state, evidence, label, listener) {
  const offered = new Set()
  const ask = game.choices(state).choices.find(choice => choice.engineId === 't:ask')
  if (!ask) return offered
  menus++
  const asking = game.select(state, ask.id).state
  const visit = (at, template, remaining, draft) => {
    layers++
    for (const choice of game.choices(at).choices) {
      if (choice.kind === 'cancel' || choice.engineId === 'cancel') continue
      const id = choice.engineId.replace(/^w\d+:/, '')
      if (concrete.test(id)) {
        words++
        offered.add(id)
        const labelIds = catalog.get(choice.label)
        if (!evidence.has(id) || (labelIds && ![...labelIds].some(candidate => evidence.has(candidate)))) {
          problems.add(`${label} · ${listener} · ${template.label} [${draft.join(' / ')}] · ${choice.label} (${id})`)
        }
      }
      if (remaining > 1) visit(game.select(at, choice.id).state, template, remaining - 1, [...draft, choice.label])
    }
  }
  for (const template of game.choices(asking).choices) {
    if (template.engineId === 'cancel') continue
    const slots = termCounts.get(template.engineId)
    assert.ok(slots !== undefined, `没有对应问法 ${template.engineId}`)
    if (slots) visit(game.select(asking, template.id).state, template, slots, [])
  }
  return offered
}

function start(seed, label) {
  const begun = game.start(seed)
  let state = begun.state
  let listener
  let step = 0
  const evidence = new Set()
  const options = () => game.choices(state).choices
  const at = () => `${label}（种子 ${seed}，第 ${step} 步 / 第 ${game.view(state).time} 拍）`
  const path = []
  read(evidence, state, begun.text)
  const select = key => {
    const choice = options().find(option => option.id === key || option.engineId === key || option.label === key)
    assert.ok(choice, `${at()} 没有「${key}」`)
    if (choice.engineId.startsWith('open:char:')) listener = choice.engineId.slice(5)
    const result = game.select(state, choice.id)
    state = result.state
    path.push(result.option)
    step++
    read(evidence, state, result.text)
    if (game.choices(state).mode === 'talk' && game.choices(state).slotIndex === 0) {
      return audit(state, evidence, at(), listener)
    }
  }
  const go = destination => {
    const route = game.route(game.view(state).location, destination)
    assert.ok(route, `${at()} 到不了 ${destination}`)
    for (const exit of route) {
      select(`move:${exit.dir}`)
      assert.equal(game.view(state).location, exit.id, at())
    }
  }
  const speak = who => { select(`open:${who}`); return select('说话') }
  const close = () => { while (game.choices(state).mode !== 'walk') select('cancel') }
  return { options, select, go, speak, close, evidence, at,
    view: () => game.view(state), state: () => state, path }
}

const opening = start(1, '开局岔口')
const atFork = opening.speak('char:child_ti')
for (const name of ['布兰', '老柯', '玛尔塔', '王城银冠城', '银冠堡', '王后寝宫外', '生锈的钥匙', '烧了一半的信']) {
  for (const [word, ids] of catalog) {
    if (word !== name && !word.startsWith(`${name}·`)) continue
    for (const id of ids) if (atFork.has(id)) problems.add(`${opening.at()} · 小蒂 · 开局不该可问 ${word} (${id})`)
  }
}
assert.ok(atFork.has('char:child_ti'), '开局连眼前的小蒂都问不出来')
assert.ok(atFork.has('loc:forge'), '开场白提到的铁匠铺问不出来')
assert.ok(atFork.has('loc:north_field_ridge'), '路牌写着北野·田埂，应当问得出')
if (atFork.has('loc:north_field')) problems.add(`${opening.at()} · 小蒂 · 只读到了「北野·田埂」却能问「北野」`)

const walked = start(2, '西野到客栈')
walked.select('open:char:child_ti')
walked.select('给东西')
walked.select('pick:item:bread')
walked.close()
walked.go('loc:west_field_wheat')
walked.go('loc:inn_back')
const atInn = walked.speak('char:old_soldier')
const bread = 'item:bread'
assert.ok(!walked.view().inventory.some(item => item.id === bread), '定向用例没有把面包交出去')
for (const id of ['char:old_soldier', 'loc:west_field_wheat', 'item:scarecrow', bread]) {
  assert.ok(walked.evidence.has(id) && atInn.has(id), `有真实证据却问不到 ${id}`)
}
const restored = game.restore(JSON.parse(JSON.stringify(walked.state())))
const replayed = game.replay(game.start(2).state, walked.path.map(option => ({ option }))).state
assert.deepEqual(game.choices(restored), game.choices(walked.state()))
assert.deepEqual(game.choices(replayed), game.choices(walked.state()))
assert.equal(game.proof(restored), game.proof(walked.state()))
assert.equal(game.proof(replayed), game.proof(walked.state()))

for (const seed of [3, 17, 41, 73]) {
  const run = start(seed, '随机走')
  let random = seed
  for (let turn = 0; turn < 110; turn++) {
    const options = run.options()
    if (!options.length) break
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    run.select(options[random % options.length].id)
  }
}
for (const problem of problems) console.log(`漏名 · ${problem}`)
console.log(`6 局 · 审了 ${menus} 次问话菜单、${layers} 层、${words} 个具体词 · ${problems.size} 条漏名`)
process.exitCode = problems.size ? 1 : 0
