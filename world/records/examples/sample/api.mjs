/*
 * 可提交的渡口样板。公开接口、菜单解释与定时事件共用种子数据。
 */
import { createInterface } from 'node:readline'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { applyEffects, testCondition } from './content/model.mjs'

const story = JSON.parse(readFileSync(new URL('./records/story.json', import.meta.url), 'utf8'))
const source = { file: 'api.mjs', owner: 'a1', block: 'branch:ferry' }
const menus = [
  { ...source, id: 'notice', options: [
    { id: 'ask', label: '等渡船回来', changes: [{ now: 'asked' }] },
    { id: 'leave', label: '放弃渡船', changes: [{ now: 'left' }, { ending: 'left' }] },
  ] },
  { ...source, id: 'return', options: [
    { id: 'board', label: '登船', shown_when: { and: [{ fact: 'asked' }, { fact: 'rang' }] },
      changes: [{ now: 'crossed' }, { ending: 'crossed' }] },
  ] },
]
const events = [{ ...source, block: 'char:guard', id: 'bell', character: 'char:guard', at: 1,
  if: { not: { fact: 'rang' } }, then: [{ now: 'rang' }] }]
const rules = [{
  ...source, block: 'char:guard', id: 'boarded', who: 'char:guard', when: { tick: true }, if: { fact: 'crossed' },
  then: [{ say: '{tell: at(player, loc:landing)}', to: 'player' }, { do: '$self: look(on=item:bell)', changes: [{ now: 'rang' }] }],
}]
const blocks = [
  { id: 'char:guard', kind: 'character' },
  { id: 'branch:ferry', kind: 'branch', closures: [{ id: 'left', fact: 'left' }, { id: 'crossed', fact: 'crossed' }] },
]
const position = state => ({ stage: story.stages[0], ending: story.endings.find(row => row.id === state.ending) ?? null })
const snapshot = state => ({ state: JSON.stringify(state), position: position(state) })
const guard = { by: 'char:guard', name: '守卫' }
const response = ({ op, state: opaque, choice, outcome }) => {
  if (op === 'content') return { version: 1, menus, events, rules, blocks, names: [], initial: [], characters: story.characters }
  if (op === 'rules') return { rules: rules.map(({ id }) => ({ id, problems: [] })) }
  if (op === 'map') return { start: 'loc:dock', places: [{ id: 'loc:dock', name: '渡口', area: '河湾' }], ways: [] }
  if (op === 'new') return { ...snapshot({ clock: 0, facts: [] }),
    voices: [{ ...guard, sentence: '{tell: not at(item:boat, loc:dock)}', text: '末班船还没回来。' }] }
  const state = JSON.parse(opaque)
  const menu = menus.find(row => row.id === state.menu)
  const available = menu?.options.filter(row => testCondition(row.shown_when, state))
  if (op === 'choices') return {
    mode: menu ? 'menu' : 'walk', position: position(state),
    choices: menu ? [...available.map(({ id, label }) => ({ id, label, kind: 'pick' })), { id: 'back', label: '取消', kind: 'cancel' }]
      : state.ending ? [] : [{ id: 'open', label: '看告示', kind: 'open' }],
    ...(menu && { audit: { menu: menu.id, view: state } }),
    ...(!menu && { audit: { view: state } }),
  }
  if (op !== 'choose') return { error: '未知请求' }
  if (outcome !== undefined) return { error: '这项没有判定', code: 'outcome_unsupported' }
  const option = available?.find(row => row.id === choice)
  const changes = option?.changes ?? []
  const eventChanges = []
  if (option) {
    applyEffects(changes, state)
    state.clock++
    for (const event of events) if (state.clock >= event.at && testCondition(event.if, state)) {
      applyEffects(event.then, state)
      eventChanges.push(...event.then)
    }
    state.menu = state.ending ? undefined : 'return'
  } else if (choice === 'open' && !menu && !state.ending) state.menu = state.facts.includes('asked') ? 'return' : 'notice'
  else if (choice === 'back' && menu) state.menu = undefined
  else return { error: '选项不可用' }
  return { ...snapshot(state), step: !!option, text: option?.label ?? '', changes: [...changes, ...eventChanges].map(change => change.now ?? change.ending),
    audit: { changes }, ...(option?.id === 'ask' && {
      said: '{tell: player: wait(on=item:boat)}', saidText: '我等末班船。',
      replies: [{ ...guard, sentence: '{tell: at(item:boat, loc:dock)}', text: '船回来了，准备上船。' }],
    }) }
}
export function createApi() { return { respond: response } }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { respond } = createApi()
  for await (const line of createInterface({ input: process.stdin })) {
    console.log(JSON.stringify(respond(JSON.parse(line))))
  }
}
