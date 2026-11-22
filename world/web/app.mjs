// 网页版：用字符显示的一局游戏。引擎和命令行、api.mjs 是同一套。
//
// 键盘：方向键走动，数字键选，F 面对跟前的人或东西，Esc 取消，N 换一局。
// 网址后面可以带 ?seed=7 指定种子。

import { Game } from '../engine/game.mjs'
import { whereIs, thingsAt, heldBy, exitList, descOf, PLAYER } from '../engine/model.mjs'
import { drawMap } from '../engine/map.mjs'
import { parts } from './world-data.js'

const game = new Game(parts)
await game.useExternalTalk()

const params = new URLSearchParams(location.search)
let seed = Number(params.get('seed') ?? 1) || 1
const started = game.handle({ op: 'new', seed })
let stateId = started.state

const el = id => document.getElementById(id)
const logEl = el('log')
const choicesEl = el('choices')
const sceneEl = el('scene')
const promptEl = el('prompt')

const DIRECTIONS = { ArrowUp: 'north', ArrowDown: 'south', ArrowLeft: 'west', ArrowRight: 'east' }
const DIRECTION_CN = { north: '北', east: '东', south: '南', west: '西', up: '上', down: '下' }
const STAGE_CN = { rumor: '村里在传国王的事', road: '在去王城的路上', castle: '王城里', cause: '在查国王为什么不醒', ending: '有了了断' }

let choices = []
// 一屏最多放几行。说话时空里的词可能四十几个——那是世界的规模，不能一次全糊在屏幕上。
// 翻页只在**这里**做：引擎的 `choices` 一直是全的，环境的基础检查是按 id 点路的，货被截掉它会红。
const PAGE_WORDS = 9
let page = 0
let shown = []
let lastSlot = ''

function line(text, cls = '') {
  if (!text) return
  for (const chunk of String(text).split('\n')) {
    const p = document.createElement('p')
    if (cls) p.className = cls
    p.textContent = chunk
    logEl.appendChild(p)
  }
  while (logEl.children.length > 160) logEl.firstChild.remove()
  logEl.scrollTop = logEl.scrollHeight
}

function sceneOf() {
  const state = game.get(stateId)
  const here = whereIs(state, PLAYER)
  const place = game.world.things.get(here)
  const exits = exitList(place).map(exit => `${DIRECTION_CN[exit.direction] ?? exit.direction}：${game.world.name(exit.to)}`)
  // 是个人就算“人”（睡着的国王、狼也一样），不能列进“东西”；
  // 钉在这地方上的（井、王座、祭坛）也不列进“东西”，它们不像是能拿走的。
  const characters = thingsAt(state, here).filter(id => id !== PLAYER && game.world.isCharacter(id))
  const things = thingsAt(state, here).filter(id => id !== PLAYER && !game.world.isCharacter(id) && !game.world.things.get(id)?.fixed)
  const people = characters.filter(id => game.world.isPerson(id))
  const others = characters.filter(id => !game.world.isPerson(id))
  return { state, here, place, exits, people, others, things }
}

function draw() {
  const { state, place, exits, people, others, things } = sceneOf()
  el('place').textContent = place?.name ?? '哪里'
  el('step').textContent = ''
  const held = heldBy(state, PLAYER).map(id => game.heldLabel(state, id))
  el('status').textContent = [
    `生命 ${state.numbers['health(player)'] ?? 10}`,
    game.timeWord(state),
    held.length ? `手上：${held.join('、')}` : '两手空空',
  ].join(' · ')

  const block = []
  const description = descOf(state, place)
  if (description) block.push(description)
  if (people.length) block.push(`人：${people.map(id => game.world.name(id)).join('、')}`)
  if (others.length) block.push(`${people.length ? '还有' : '这儿有'}：${others.map(id => game.world.name(id)).join('、')}`)
  if (things.length) block.push(`东西：${things.map(id => game.world.name(id)).join('、')}`)
  if (exits.length) block.push(`路：${exits.join('　')}`)
  sceneEl.textContent = block.join('\n')

  const map = drawMap(state, game.world)
  el('map').textContent = map.join('\n')
  el('map').style.display = map.length ? '' : 'none'

  const answer = game.handle({ op: 'choices', state: stateId })
  choices = answer.choices
  const slot = answer.mode === 'talk' ? `${answer.slot.index}:${answer.slot.name}` : ''
  if (slot !== lastSlot) { lastSlot = slot; page = 0 }
  shown = pageOf(answer, choices)
  promptEl.textContent = answer.mode === 'talk'
    ? `（在说一句话：现在填「${answer.slot.name}」）`
    : answer.mode === 'menu' ? '（菜单）' : ''
  choicesEl.replaceChildren()
  shown.forEach((choice, index) => {
    const button = document.createElement('button')
    if (choice.kind === 'cancel') button.className = 'cancel'
    else if (choice.kind === 'more') button.className = 'more'
    const key = document.createElement('span')
    key.className = 'key'
    key.textContent = index < 9 ? String(index + 1) : ''
    button.appendChild(key)
    button.appendChild(document.createTextNode(choice.label))
    button.addEventListener('click', () => take(choice.id))
    choicesEl.appendChild(button)
  })
}

/**
 * 这一屏显示哪几行。只给世界层（第 2 个空起，词来自人和东西）翻页。
 * 第 0、1 层是句型和说法，长短由 `grammar/talk.json` 定，十几项一屏放得下。
 */
function pageOf(answer, all) {
  const words = all.filter(choice => choice.kind !== 'cancel')
  const cancel = all.filter(choice => choice.kind === 'cancel')
  if (answer.mode !== 'talk' || (answer.slot?.index ?? 0) < 2 || words.length <= PAGE_WORDS) return all
  const pages = Math.ceil(words.length / PAGE_WORDS)
  const at = ((page % pages) + pages) % pages
  const slice = words.slice(at * PAGE_WORDS, at * PAGE_WORDS + PAGE_WORDS)
  return [...slice, { id: '__more', kind: 'more', label: `换一批（第 ${at + 1}/${pages} 批）` }, ...cancel]
}

function take(choiceId) {
  // 换一批只翻这一屏：不花时间，也不进引擎。
  if (choiceId === '__more') { page += 1; draw(); return }
  page = 0
  const result = game.handle({ op: 'choose', state: stateId, choice: choiceId })
  if (result.error) { line(`出错：${result.error}`, 'meta'); return }
  stateId = result.state
  // result.text 已经是完整的一段（玩了什么、谁说了什么），不要再自己拼一遍。
  line(result.text)
  draw()
}

function restart(nextSeed) {
  seed = nextSeed
  const begun = game.handle({ op: 'new', seed })
  stateId = begun.state
  logEl.replaceChildren()
  line(`—— 种子 ${seed} ——`, 'meta')
  line(begun.text)
  line('')
  draw()
}

document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const key = event.key
  if (key >= '1' && key <= '9') {
    const choice = shown[Number(key) - 1]
    if (choice) { event.preventDefault(); take(choice.id) }
    return
  }
  if (key === 'Escape') {
    const cancel = choices.find(choice => choice.kind === 'cancel')
    if (cancel) { event.preventDefault(); take(cancel.id) }
    return
  }
  if (key === 'f' || key === 'F') {
    const open = choices.filter(choice => choice.kind === 'open')
    if (open.length) { event.preventDefault(); take(open[0].id) }
    return
  }
  if (key === 'n' || key === 'N') { event.preventDefault(); restart(seed + 1); return }
  const direction = DIRECTIONS[key]
  if (direction) {
    const move = choices.find(choice => choice.id === `move:${direction}`)
    if (move) { event.preventDefault(); take(move.id) }
  }
})

line(`—— 种子 ${seed} ——`, 'meta')
line(started.text)
line('')
draw()
