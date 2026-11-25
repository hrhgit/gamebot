// 引擎主体：一局游戏的状态、玩家现在能选什么、选完世界怎么变。
//
// 状态就是 model.createState 建出来的那份，存在 Game 里，用 s0、s1 这样的编号指代。
// 每个选择都从旧状态派生一个新状态，旧状态还在，所以同一个状态可以试好几种选择。

import {
  makeWorld, createState, PLAYER, hasFact, addFact, removeFact, setValueFact, valueFact, setFlag,
  whereIs, holderOf, thingsAt, heldBy, heldCount, number, scopeOf, exitList, descOf, textOf, arrive,
} from './model.mjs'
import { makeRenderer } from './render.mjs'
import { compileRules, choose as chooseRule, checkAll, indexFacts } from './rules.mjs'
import { makeDice, check as rollCheck } from '../numbers/dice.mjs'
import { parse, parseContent, format } from '../grammar/parse.mjs'

const DIRECTIONS = ['north', 'east', 'south', 'west', 'up', 'down']
const DIRECTION_LABEL = { north: '北', east: '东', south: '南', west: '西', up: '上', down: '下' }
const NAME_KIND = /^(?:char|loc|place|item|secret|dread):/
const CANCEL = { id: 'cancel', label: '取消', kind: 'cancel' }
const ENDING = /^ending\(story:main, ending:([a-z_0-9]+)\)$/
const endingOf = state => ENDING.exec(state.facts.findLast(fact => ENDING.test(fact)))?.[1] ?? null
// 只是看、读、闻、掂这类动作：做完要把这东西的描写说出来。
const COMPARE = {
  '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  '=': (a, b) => a === b, '!=': (a, b) => a !== b,
}
// 一个角色最多记多少条。检查会开几千个状态，每条记忆都会被复制，所以不能无限长。
const MEMORY_LIMIT = 60
// 站着等的时候换着说，别让同一句话重复十几次。
const WAIT_LINES = [
  place => `你在${place}站了一会儿。`,
  place => '你又站了一会儿。',
  place => '你没有动。',
  place => '你换了个脚站着。',
  place => '你把脚底下的土踩平了一小块。',
  place => '你听着四周的声音，什么也没变。',
  place => '你又在原地站了一阵。',
]
// 保留多少个旧状态（每个约 50–100 KB）。512 个 ≈ 50 MB；一局玩到几千拍也不会无限涨。
const MAX_STATES = 512

// 会长的那几样。名字、涨了怎么说、掉了一句话，都在这张表里——
// 别处不许再写“力气+1”这种提示，也不许把数值说成术语。
const GROWABLE = ['strength', 'agility', 'wits', 'charm']
const STAT_TEXT = {
  strength: { name: '力气', what: '管硬碰硬', some: '你觉得自己的力气大了些。', much: '你的力气一下子长了一截。', down: '你觉得身上发沉，力气不如刚才。' },
  agility: { name: '手快', what: '管脱身和躲开', some: '你的手脚比刚才利落了。', much: '你的动作忽然快得连自己都愣了一下。', down: '手脚有点不听使唤。' },
  wits: { name: '脑子', what: '管看穿和想出办法', some: '你忽然听懂了一句以前没听懂的话。', much: '好几件事在你脑子里一下就对上了。', down: '脑子里有点糊。' },
  charm: { name: '嘴', what: '管说动别人', some: '你开口的时候，嗓子比刚才稳。', much: '你说什么，别人都像愿意信。', down: '你说话没刚才那么管用了。' },
  health: { name: '生命', what: '管撑不撑得住', some: '身上的伤好了些。', much: '你觉得整个人都轻了。', down: '你身上又疼起来了。' },
}

const OBSERVE_ACTIONS = new Set(['look', 'read', 'listen', 'sniff', 'weigh', 'count', 'pet', 'peer_face', 'check_pulse', 'call_name', 'hold_hand'])

// “没有这个选项”的那几句：答案是它们时，`choose` 会标 `error: 'unknown-choice'`。
const STALE_CHOICE = /^(这个选项现在没用了。|这个选项没了。)$/

/**
 * 复制一份状态。每个选择都要复制一次（旧的状态必须还能用），所以快慢直接影响手感：
 * 手写的这一版比 structuredClone 快三倍多（0.16ms → 0.05ms），因为状态里全是普通对象和数组。
 * 万一哪天状态里混进了 Map、Date 之类，就退回 structuredClone，不要自己猜。
 */
const clonePlain = value => {
  if (Array.isArray(value)) {
    const out = new Array(value.length)
    for (let index = 0; index < value.length; index++) out[index] = clonePlain(value[index])
    return out
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) throw new Error('状态里出现了不是普通对象的东西')
    const out = {}
    for (const key of Object.keys(value)) out[key] = clonePlain(value[key])
    return out
  }
  return value
}

const clone = state => {
  try {
    return clonePlain(state)
  } catch {
    return typeof structuredClone === 'function' ? structuredClone(state) : JSON.parse(JSON.stringify(state))
  }
}

/** 简短唯一的选项 id，不跟取消撞。 */
const idOf = (prefix, value) => `${prefix}:${value}`

export class Game {
  constructor(parts) {
    this.parts = parts
    this.world = makeWorld(parts)
    this.render = makeRenderer(this.world)
    this.rules = parts.rules ?? []
    this.compiled = compileRules(this.rules, this.world.grammar)
    this.ruleProblems = checkAll(this.rules, this.world.grammar, {
      actions: this.world.behaviors.actions,
      encounters_example: this.world.behaviors.encounters,
    })
    this.states = new Map()
    this.counter = 0
    this.talkModule = null
    this.nameIndex = null
  }

  /** a1 的 grammar/talk.mjs 在就用它的，不在就用引擎自带的。 */
  async useExternalTalk() {
    try {
      const url = new URL('../grammar/talk.mjs', import.meta.url).href
      const module = await import(url)
      if (typeof module.talkChoices === 'function') this.talkModule = module.talkChoices
      // a1 那边维护着一份 role:/mood:/secret: 的中文名表，世界数据里没有的词用它的兜底，
      // 免得菜单和回话里露出 role:older_brother 这种生 id。
      if (typeof module.vocabNames === 'function') {
        const vocab = module.vocabNames()
        if (vocab && typeof vocab === 'object') {
          this.world.data.names ??= {}
          for (const [id, name] of Object.entries(vocab)) {
            if (this.world.data.names[id] === undefined) this.world.data.names[id] = name
          }
        }
      }
    } catch { this.talkModule = null }
    this.nameIndex = null
    return this
  }

  // ---------- 状态 ----------

  add(state) {
    const id = `s${this.counter++}`
    this.states.set(id, state)
    // 旧状态是给“同一个状态试几种选择”用的（检查、回看）。但每一个都是一整份世界快照
    // （长局里能有 100 KB 左右），一局几千拍就是几百 MB——浏览器标签页开着不关会一直涨。
    // 所以只留最近 MAX_STATES 个；要更久的历史，自己拿着引用。
    if (this.states.size > MAX_STATES) {
      const oldest = this.states.keys().next().value
      this.states.delete(oldest)
    }
    return id
  }

  get(id) {
    return this.states.get(id) ?? null
  }

  newGame(seed = 1) {
    const state = createState(this.world, Number(seed) || 1)
    this.rememberNames(state)
    return this.add(state)
  }

  /** 开局给玩家看的话：世界的开场白、跟前的人说的第一句、身上带着什么。 */
  openingText(state) {
    const lines = []
    const intro = this.world.data.intro
    if (typeof intro === 'string' && intro.trim()) lines.push(intro.trim())
    // 开场白最后一句往往是“然后你听见有人在你旁边说话”——那就让旁边的人真的开口。
    const here = whereIs(state, PLAYER)
    for (const id of thingsAt(state, here)) {
      const person = this.world.things.get(id)
      if (!this.canGreet(state, id)) continue
      state.met[id] = true
      addFact(state, `met(${id})`)
      lines.push(`${person.name}：「${person.greeting}」`)
    }
    lines.push(this.handsLine(state))
    const text = lines.join('\n\n')
    this.rememberNames(state, text)
    return text
  }

  canGreet(state, id) {
    const person = this.world.things.get(id)
    return !!person?.greeting && !(state.met ??= {})[id] &&
      (person.greeting_when === undefined || this.meets(state, person.greeting_when, { actor: PLAYER, target: id }))
  }

  handsLine(state) {
    const held = heldBy(state, PLAYER)
    if (!held.length) return '你身上什么也没带。'
    const parts = held.map(id => {
      const thing = this.world.things.get(id)
      const count = Number(thing?.count ?? 1)
      return count > 1 ? `${thing.name}×${count}` : thing.name
    })
    return `你身上只有：${parts.join('、')}。`
  }

  // ---------- 现在能选什么 ----------

  choicesOf(state) {
    const ui = state.ui ?? { mode: 'walk' }
    if (ui.mode === 'talk') return this.talkChoicesOf(state, ui)
    if (ui.mode === 'menu') return this.menuChoicesOf(state, ui)
    return this.walkChoicesOf(state)
  }

  walkChoicesOf(state) {
    const here = whereIs(state, PLAYER)
    const place = this.world.things.get(here)
    const exits = place?.exits ?? {}
    const choices = []
    for (const direction of DIRECTIONS) {
      if (!this.exitOf(place, direction)) continue
      choices.push({ id: idOf('move', direction), label: `往${DIRECTION_LABEL[direction]}走`, kind: 'move' })
    }
    // 这一格自己的动作：有些关口是“你站在这儿能做的事”（蹚水、爬墙、敲钟），
    // 不该硬挂在某一件东西上。给地方一个 trait，它的菜单就进走路菜单。
    if (place) {
      this.menuEntries(state, here).forEach((entry, index) => {
        if (!entry.does) return
        choices.push({ id: idOf('place', String(index)), label: entry.label, kind: 'move' })
      })
    }
    for (const id of thingsAt(state, here)) {
      if (id === PLAYER) continue
      const thing = this.world.things.get(id)
      if (!thing) continue
      choices.push({ id: idOf('open', id), label: thing.name, kind: 'open' })
    }
    // 站着等一等：也算一拍。有的门只有夜里才开，玩家得有办法把时间往前推。
    choices.push({ id: 'wait', label: '在这儿站一会儿', kind: 'move' })
    // 随时能看自己：属性涨了得有个地方看，不能只写在提示里。
    choices.push({ id: 'measure', label: '看看自己', kind: 'move' })
    // 手上有东西的时候才出现：点开是手上的每一样（打量 / 放下）。
    // 标签上必须带件数：**环境的基础检查（`checks/base.mjs`「物品数量与转交」）就读这一行的数字**，
    // 拿它和点开之后的清单对。曾经我为了听玩家的话把它改成光秃秃的「你手上」，
    // 基础检查立刻红了一整片「你手上的数量与清单 4 件不一致」——**这不是我的接口，不能动。**
    // 玩家那边「哪四件」的疑惑，靠点进去看见清单来回答，不靠删掉数字。
    const holding = heldBy(state, PLAYER)
    if (holding.length) {
      // 数“件”而不是“样”：三枚铜币是三个。
      const units = holding.reduce((sum, id) => sum + this.heldQuantity(state, id, PLAYER), 0)
      choices.push({ id: idOf('open', PLAYER), label: `你手上（${units} 件）`, kind: 'open' })
    }
    return { mode: 'walk', choices }
  }

  talkChoicesOf(state, ui) {
    const frame = lastFrame(ui)
    const result = this.askTalk(frame.listener, frame.draft, state)
    return {
      mode: 'talk',
      slot: { index: result.slot.index, name: result.slot.name },
      // 协议必须把词给全：`checks/base.mjs` 的走查路线是**按 id 点**的，它不会翻页，
      // 少一个 id 就红一片。一屏放不下时怎么翻，是网页显示层的事（`web/app.mjs`）。
      choices: [...result.choices.map(choice => ({ id: choice.id, label: choice.label, kind: 'word' })), CANCEL],
    }
  }

  askTalk(listener, draft, state) {
    const request = { grammar: this.world.grammar, view: this.viewOf(state, listener), listener, draft }
    if (this.talkModule) {
      try { return this.talkModule(request) } catch (error) {
        // **退回要出声**：外部说话模块抛错时，以前是纯静默降级——菜单还在，只是词少了一半，
        // 看起来和“词池被截”一模一样（a1 打错一个变量名，查了很久才意识到不是截断）。
        // 所以：同一句话只警告一次（免得刷屏），并在状态上计数，检查可以断言它一直是 0。
        const message = String(error?.message ?? error)
        this.talkErrors ??= new Set()
        if (!this.talkErrors.has(message)) {
          this.talkErrors.add(message)
          console.warn(`[talk] 外部说话模块出错，退回引擎自带的：${message}`)
        }
        state.talkFellBack = (state.talkFellBack ?? 0) + 1
      }
    }
    return this.builtinTalk(request)
  }

  /** 全局索引只编一次。同一处撞上长短名字时，先认完整的长名。 */
  nameMatches() {
    if (this.nameIndex) return this.nameIndex
    const idsByName = new Map()
    const add = (id, value) => {
      const name = typeof value === 'string' ? value : value?.name
      if (!NAME_KIND.test(id) || typeof name !== 'string' || !name || name === id) return
      const ids = idsByName.get(name) ?? new Set()
      ids.add(id)
      idsByName.set(name, ids)
    }
    for (const [id, value] of Object.entries(this.world.data.names ?? {})) add(id, value)
    for (const [id, thing] of this.world.things) add(id, thing.name)
    const alternatives = [...idsByName.keys()].sort((a, b) => b.length - a.length)
      .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    this.nameIndex = { idsByName, pattern: alternatives.length ? new RegExp(alternatives.join('|'), 'g') : null }
    return this.nameIndex
  }

  rememberNames(state, text = '') {
    const known = state.knownNames ??= {}
    const here = whereIs(state, PLAYER)
    const place = this.world.things.get(here)
    const frame = lastFrame(state.ui ?? {})
    const visible = [here, ...thingsAt(state, here), ...heldBy(state, PLAYER)]
      .filter(id => this.world.things.has(id) && NAME_KIND.test(id))
    if (frame?.kind === 'contents') visible.push(...this.contentsOf(state, frame.target))
    for (const id of visible) known[id] = true

    const { pattern, idsByName } = this.nameMatches()
    if (!pattern) return
    // 网页和命令行都会显示当前描写及相邻路牌。说话菜单本身不产生证据。
    const lines = [text, descOf(state, place), ...visible.map(id => this.world.name(id)),
      ...exitList(place).map(({ to }) => this.world.name(to))]
    for (const line of lines) {
      if (!line) continue
      for (const match of line.matchAll(pattern)) {
        for (const id of idsByName.get(match[0])) known[id] = true
      }
    }
  }

  viewOf(state, listener) {
    const scope = scopeOf(state, this.world)
    const here = thingsAt(state, scope.here).filter(id => id !== PLAYER)
    const held = heldBy(state, PLAYER)
    const known = new Set([scope.here, ...here, ...held, ...Object.keys(state.knownNames ?? {})])
    for (const fact of state.facts) {
      const match = /^(?:met\((char:[^,)]+)\)|been\(player, (loc:[^,)]+)\)|knows\(player, (secret:[^,)]+)\))$/.exec(fact)
      if (match) known.add(match[1] ?? match[2] ?? match[3])
    }
    // 旧快照仍可用已有的见面、到访和内情事实恢复词池。
    for (const [id, met] of Object.entries(state.met ?? {})) if (met) known.add(id)
    const observed = (near, prefix) => [...new Set([...near, ...known])]
      .filter(id => id && prefix.test(id) && known.has(id))
      .map(id => ({ id, name: this.world.things.has(id) ? this.world.name(id) : this.world.word(id) }))
    const persons = observed(scope.persons, /^char:/)
    const things = observed(scope.items, /^item:/)
    const places = observed(scope.places, /^(?:loc|place):/)
    const names = Object.fromEntries(Object.entries(this.world.data.names ?? {})
      .filter(([id]) => !NAME_KIND.test(id) || known.has(id)))
    const traits = this.traitsMap()
    return {
      persons,
      things,
      places,
      here,
      held,
      player: { id: PLAYER, name: this.world.name(PLAYER) },
      traits,
      forceable: things.filter(({ id }) => traits[id]?.includes('door') ||
        (traits[id]?.includes('container') && this.world.things.get(id)?.state?.open === false)).map(({ id }) => id),
      received: (state.memory[listener] ?? []).flatMap(entry => {
        const prefix = `${listener}: give(to=player, thing=`
        return entry.saw?.startsWith(prefix) ? [entry.saw.slice(prefix.length, -1)] : []
      }),
      names,
      knownNames: known,
      facts: state.facts,
      numbers: state.numbers,
      step: state.step,
      events: this.sayableEvents(state, { persons: persons.map(x => x.id), items: things.map(x => x.id), places: places.map(x => x.id) }),
      scope,
    }
  }

  /** 能说出口的事：行为模板里的动作，去掉要掷骰子的和带 result 的。 */
  sayableEvents(state, scope) {
    const events = []
    for (const [name, action] of Object.entries(this.world.behaviors.actions ?? {})) {
      if (action.check) continue
      const template = typeof action.event === 'string' ? action.event : null
      if (!template) continue
      let parsed
      try { parsed = parseContent(template, this.world.grammar, { variables: true }) } catch { continue }
      const node = parsed?.content
      if (!node || node.kind !== 'event') continue
      const args = []
      let bad = false
      for (const arg of node.args) {
        if (arg.key === 'result') { bad = true; break }
        const variable = arg.value?.kind === 'var' ? arg.value.name : null
        const list = this.eventArgument(arg.key, variable, scope)
        if (list.length < 3) { bad = true; break }
        args.push({ key: arg.key, label: argLabel(arg.key), options: list })
      }
      if (bad || !args.length) continue
      events.push({ name, label: action.meaning ? shortMeaning(action.meaning) : name, args })
    }
    return events
  }

  eventArgument(key, variable, scope) {
    const people = scope.persons.map(id => ({ id, name: this.world.name(id) }))
    const items = scope.items.map(id => ({ id, name: this.world.name(id) }))
    const places = scope.places.map(id => ({ id, name: this.world.name(id) }))
    if (variable === 'picked' || key === 'thing' || key === 'with') return items
    if (key === 'to') return people
    if (key === 'at') return places
    if (key === 'on' || key === 'target') return [...people, ...items]
    return [...people, ...items, ...places]
  }

  menuChoicesOf(state, ui) {
    const frame = lastFrame(ui)
    const target = frame.target
    const choices = []
    if (frame.kind === 'main') {
      this.menuEntries(state, target).forEach((entry, index) => {
        // 菜单项的 id 是**位置**（m:0、m:1），改一条菜单就全挪位；把动作名一起给出去，
        // 检查就能按 'look'/'read' 这种稳定的名字找，不用背标签（标签会被人改）。
        choices.push({ id: idOf('m', index), label: entry.label, kind: 'pick', action: entry.does ?? entry.then ?? entry.opens ?? null })
      })
    } else if (frame.kind === 'pick') {
      for (const id of this.heldChoices(state, frame)) {
        // 递出去/用掉的是**一样**，不是整叠。以前这里对非 give 的挑选（付过桥费、上锁）
        // 用的是「你手上」那种标签，玩家看到「铜币×2」就以为要给两枚，实际只扣一枚。
        const label = this.giftLabel(id)
        choices.push({ id: idOf('pick', id), label, kind: 'pick' })
      }
    } else if (frame.kind === 'contents') {
      for (const id of this.contentsOf(state, target)) {
        choices.push({ id: idOf('take', id), label: this.world.name(id), kind: 'pick' })
      }
    } else if (frame.kind === 'holding') {
      for (const id of heldBy(state, PLAYER)) {
        choices.push({ id: idOf('hold', id), label: this.heldLabel(state, id), kind: 'pick' })
      }
    } else if (frame.kind === 'strategies') {
      this.strategiesFor(state, target).forEach((strategy, index) => {
        choices.push({ id: idOf('s', index), label: strategy.label, kind: 'pick' })
      })
    }
    choices.push(CANCEL)
    return { mode: 'menu', choices }
  }

  contentsOf(state, target) {
    return thingsAt(state, target).filter(id => {
      const thing = this.world.things.get(id)
      return thing?.kind === 'item' && !thing.fixed
    })
  }

  /** 对着这个东西能做的事：由它的性质、它现在的状态、玩家手上有什么决定。 */
  menuEntries(state, target) {
    const thing = this.world.things.get(target)
    if (!thing) return []
    const entries = []
    const seen = new Set()
    const asleep = hasFact(state, `asleep(${target})`)
    // 看自己：玩家那一格里永远有一项「看看自己」，不然 Attributes 涨了也没处看。
    if (target === PLAYER) {
      entries.push({ label: '看看自己', does: 'measure_self' })
      seen.add('看看自己|measure_self')
    }
    // 拿在手上的东西：先给一个“放下”。
    if (heldBy(state, PLAYER).includes(target)) {
      entries.push({ label: '放下', does: 'drop' })
      seen.add('放下|drop')
    }
    for (const trait of thing.traits ?? []) {
      for (const entry of this.world.behaviors.traits?.[trait]?.menu ?? []) {
        if (asleep && entry.then === 'give') continue
        if (entry.opens === 'pick_held_item' && !this.heldChoices(state, { ...entry, target }).length) continue
        if (entry.requires_text && !(typeof thing.text === 'string' && thing.text.trim())) continue
        // 已经拿在手上的东西，菜单里不该再有“拿起”。
        if (entry.does === 'take' && heldBy(state, PLAYER).includes(target)) continue
        if (entry.shown_when !== undefined && !this.meets(state, entry.shown_when, { actor: PLAYER, target })) continue
        // 菜单项可以带条件；**被它调用的那个动作也可以**——写内容的人自然会把“这件事现在不能做了”
        // 挂在动作上（比如求王后：她让人看着你之后，这条路就关了）。不认它，那条条件就是白写。
        const called = entry.does ? this.world.behaviors.actions?.[entry.does] : null
        if (called?.shown_when !== undefined && !this.meets(state, called.shown_when, { actor: PLAYER, target })) continue
        const key = `${entry.label}|${entry.does ?? entry.opens}`
        if (seen.has(key)) continue
        seen.add(key)
        entries.push(entry)
      }
    }
    // 给东西是玩家对世界的动作，不是社交动作：狗、灵体、睡着的人一样能收。
    // （“说话”仍然只有 person 才有——对着狗不会弹出句型。）
    const hostileAnimal = this.world.hasTrait(target, 'foe') && this.world.hasTrait(target, 'animal') && !this.world.isPerson(target)
    if (thing.kind === 'char' && !asleep && !hostileAnimal && heldBy(state, PLAYER).length && !entries.some(entry => entry.then === 'give' || entry.label === '给东西')) {
      const key = '给东西|pick_held_item'
      if (!seen.has(key)) {
        seen.add(key)
        entries.push({ label: '给东西', opens: 'pick_held_item', then: 'give' })
      }
    }
    if (thing.kind !== 'loc' && !entries.length) entries.push({ label: '打量', does: 'look' })
    return entries
  }

  strategiesFor(state, target) {
    const list = this.world.behaviors.encounters?.[target] ?? []
    return list.filter(strategy =>
      (!(strategy.opens === 'pick_held_item' || strategy.then) ||
        this.heldChoices(state, { ...strategy, target, then: strategy.then ?? strategy.does }).length > 0) &&
      (strategy.shown_when === undefined || this.meets(state, strategy.shown_when, { actor: PLAYER, target })))
  }

  heldChoices(state, { pick_trait: trait, then, target }) {
    return heldBy(state, PLAYER).filter(id =>
      (!trait || this.world.hasTrait(id, trait)) &&
      (then !== 'unlock' || hasFact(state, `key(${id}, ${target})`)))
  }

  // ---------- 选一项 ----------

  choose(state, choiceId) {
    const next = clone(state)
    this.syncEnding(next)
    const result = this.apply(next, String(choiceId))
    // 「又看了一遍，还是那些」：重复观察不花时间（review 第 2 轮：「重复查看已读信息却消耗一小时」）。
    // 判据要严：同一句话、**事实和数字都没变**才算重复；记忆和时间不算（它们本来就该动）。
    // 只要这一遍真的看见了新东西（事实变了、规则插了话、文字不同），照常走一拍。
    if (result.repeat && sameWorld(state, next, result.touched)) {
      const fresh = clone(state)
      fresh.ui = next.ui
      fresh.last = result.text
      // “看过第几眼”要留下：这一拍虽然不花时间（重复观察），眼睛确实看过了——
      // 否则兜底句每眼都从第一遍算起，玩家会连看到同一句（a1 的试玩 18）。
      if (next.eyeLooks) fresh.eyeLooks = { ...next.eyeLooks }
      this.rememberNames(fresh, result.text)
      return { state: this.add(fresh), step: false, text: result.text }
    }
    next.last = result.text
    // 这一拍有没有把「正在跟他说话的人」挪走：有就把菜单收掉（`settleMenu` 里写着为什么）。
    const gone = this.settleMenu(next)
    if (gone) result.text = [result.text, gone].filter(Boolean).join('\n')
    this.rememberNames(next, result.text)
    const answer = { state: this.add(next), step: result.step, text: result.text }
    // 「这个选项没了」不是世界在说话，是**调用方传了一个过时/不存在的选项 id**。
    // 单独标出来，工具和检查才能分清“世界拒绝了我”和“我把参数传错了”——
    // b6 两次、b2 一次，都是把 label 当 id 传，看到这句话以为闸门没生效。
    if (!result.step && STALE_CHOICE.test(String(result.text ?? '').trim())) answer.error = 'unknown-choice'
    // 只有说出一整句话才有 said / replies；别的时候这两个键根本不出现。
    if (result.said !== undefined) {
      answer.said = result.said
      answer.replies = result.replies ?? []
    }
    return answer
  }

  apply(state, choiceId) {
    const ui = state.ui ?? (state.ui = { mode: 'walk' })

    if (choiceId === 'cancel') return this.cancel(state, ui)
    if (choiceId === 'wait') return this.doWait(state)
    // 看自己不算一拍：它不花时间，也不改世界。
    if (choiceId === 'measure') return note(this.statSheet(state))

    if (ui.mode === 'walk') {
      if (choiceId.startsWith('move:')) return this.doMove(state, choiceId.slice(5))
      // 这一格自己的动作（地方上的 menu）：不需要先打开什么，直接就做。
      if (choiceId.startsWith('place:')) {
        const entry = this.menuEntries(state, whereIs(state, PLAYER))[Number(choiceId.slice(6))]
        if (!entry?.does) return note('这个选项现在没用了。')
        return this.runAction(state, ui, entry.does, PLAYER, whereIs(state, PLAYER))
      }
      if (choiceId.startsWith('open:')) return this.openMenu(state, choiceId.slice(5))
      return note('这个选项现在没用了。')
    }

    if (ui.mode === 'talk') {
      const frame = lastFrame(ui)
      frame.draft = [...(frame.draft ?? []), choiceId]
      let result
      try {
        result = this.askTalk(frame.listener, frame.draft, state)
      } catch (error) {
        // 选项对不上（客户端过时、或者乱传了 id）：把半句话丢掉，玩家看到一句话就行，
        // 细节写到标准错误里，方便调 talk.json。
        frame.draft = []
        process.stderr.write?.(`talk: ${error.message}（draft ${choiceId}）\n`)
        return note('这个选项没了。')
      }
      if (!result.done) return note('')
      frame.draft = []
      return this.doSay(state, result.said, frame.listener)
    }

    if (ui.mode === 'menu') {
      const frame = lastFrame(ui)
      if (frame.kind === 'main') {
        if (!choiceId.startsWith('m:')) return note('这个选项没了。')
        const entry = this.menuEntries(state, frame.target)[Number(choiceId.slice(2))]
        if (!entry) return note('这个选项没了。')
        return this.takeMenuEntry(state, ui, frame.target, entry)
      }
      if (frame.kind === 'pick') {
        const picked = choiceId.slice(5)
        if (!choiceId.startsWith('pick:') || !this.heldChoices(state, frame).includes(picked)) return note('这个选项没了。')
        // 选完了就回到上一层菜单，不然会一直停在那张“用哪一样”的列表上。
        ui.frames.pop()
        return this.runThing(state, ui, frame, frame.then, frame.target, picked)
      }
      if (frame.kind === 'contents') {
        const item = choiceId.slice(5)
        if (!choiceId.startsWith('take:') || !this.contentsOf(state, frame.target).includes(item)) return note('这个选项没了。')
        ui.frames.pop()
        return this.runAction(state, ui, 'take', PLAYER, item)
      }
      if (frame.kind === 'holding') {
        if (!choiceId.startsWith('hold:')) return note('这个选项没了。')
        const held = choiceId.slice(5)
        if (!heldBy(state, PLAYER).includes(held)) return note('你手上没有它了。')
        return this.openHeld(state, ui, held)
      }
      if (frame.kind === 'strategies') {
        if (!choiceId.startsWith('s:')) return note('这个选项没了。')
        const strategy = this.strategiesFor(state, frame.target)[Number(choiceId.slice(2))]
        if (!strategy) return note('这个办法现在用不了。')
        return this.takeStrategy(state, ui, frame.target, strategy)
      }
    }
    return note('这个选项现在没用了。')
  }

  cancel(state, ui) {
    if (ui.mode === 'talk') {
      const frame = lastFrame(ui)
      if ((frame.draft ?? []).length) { frame.draft = []; return note('（这一句不算。）') }
      ui.frames.pop()
      ui.mode = ui.frames.length ? 'menu' : 'walk'
      if (!ui.frames.length) ui.frames = undefined
      return note('你不再说了。')
    }
    if (ui.mode === 'menu') {
      // 「你把手收了回来」本来是为“正要递东西、又收回手”写的（a2-10）。
      // 可是在**看一样东西的菜单**里退出时也这么说，玩家会以为自己做了一个动作（review 第 2 轮）。
      // 按菜单的种类给句子：递东西/拿在手上 → 收回手；其它 → 只是不看了。
      const kind = lastFrame(ui)?.kind
      ui.frames.pop()
      // 「给东西/用哪一样」这一层退出，才是真的“手收回来”（a2-10 的原意）。
      if (kind === 'pick') return note('你把手收了回来。')
      if (!ui.frames.length) {
        ui.mode = 'walk'
        ui.frames = undefined
        return note(kind === 'holding' ? '你把手收了回来。' : '（你不再看了。）')
      }
      return note('（回到上一层。）')
    }
    return note('')
  }

  openMenu(state, target) {
    // “你手上”：没有格子、没有出口，只是一份自己身上的东西。
    if (target === PLAYER) {
      const holding = heldBy(state, PLAYER)
      state.ui = { mode: 'menu', frames: [{ kind: 'holding', target: PLAYER }] }
      return note(holding.length ? `你手上：${holding.map(id => this.heldLabel(state, id)).join('、')}。` : '你两手空空。')
    }
    if (!this.world.things.has(target)) return note('这里没有那样东西。')
    // 只能对着**就在这一格**的人或东西点开菜单。以前这里只查“世界上有没有”，
    // 于是能从浅湾打开湖心岛的水下的东西、隔着半张地图给它东西（规则看不见那个事件，
    // 玩家会以为送出去的戒指没反应）。手上拿着的东西也允许打开。
    if (!thingsAt(state, whereIs(state, PLAYER)).includes(target) && !heldBy(state, PLAYER).includes(target)) return note('这儿没有那样东西。')
    state.ui = { mode: 'menu', frames: [{ kind: 'main', target }] }
    const thing = this.world.things.get(target)
    const lines = [`${thing.name}就在你面前。`]
    const description = descOf(state, thing)
    if (description) {
      lines.push(description)
      // 已经把这个人的样子报过一遍了：之后“打量”只给新的一层，不重报 desc。
      ;(state.described ??= {})[target] = true
    }
    // 第一次面对面，这个人先开口招呼一句。招呼语只是引子：不进记忆、不触发规则。
    if (thing.kind === 'char' && this.canGreet(state, target)) {
      state.met[target] = true
      addFact(state, `met(${target})`)
      lines.push(`「${thing.greeting}」`)
    }
    return note(lines.join('\n'))
  }

  /** 从“你手上”点开某一样：菜单压在手上那一层上面，取消就回到手上的列表。 */
  openHeld(state, ui, target) {
    ui.frames.push({ kind: 'main', target })
    const thing = this.world.things.get(target)
    const lines = [`${this.heldLabel(state, target)}就在你手上。`]
    const description = descOf(state, thing)
    if (description) {
      lines.push(description)
      ;(state.described ??= {})[target] = true
    }
    return note(lines.join('\n'))
  }

  /** 一条出口：数据里可以写成 "north": "loc:x"，也可以写成 { "to": "loc:x", "gate": {...}, "blocked": "…" }。 */
  exitOf(place, direction) {
    const raw = place?.exits?.[direction]
    if (!raw) return null
    if (typeof raw === 'string') return { to: raw }
    if (typeof raw === 'object' && raw.to) return raw
    return null
  }

  /** 这一拍的事实索引（按谓词名分组）。同一个状态里事实没变就复用，省得每条规则都扫一遍全表。 */
  factsIndexFor(state) {
    const cached = this.__factsIndex
    if (cached && cached.facts === state.facts && cached.count === state.facts.length) return cached.index
    const index = indexFacts(state.facts, this.world.grammar)
    const locks = index.get('locked')
    if (locks) {
      // 对话规则和门的动作都按眼下的锁况判断。
      index.set('locked', locks.filter(fact => {
        const target = fact.content.terms[0]?.id
        return !target || this.isLocked(state, target)
      }))
    }
    this.__factsIndex = { facts: state.facts, count: state.facts.length, index }
    return index
  }

  doMove(state, direction) {
    const from = whereIs(state, PLAYER)
    const place = this.world.things.get(from)
    const exit = this.exitOf(place, direction)
    if (!exit) return note('那边过不去。')
    const blocked = () => {
      const text = exit.blocked ?? '那边过不去。'
      return note(typeof text === 'string' ? text : '那边过不去。')
    }
    // 出口上的条件：不满足就过不去，说一句为什么。
    if (exit.gate !== undefined && !this.meets(state, exit.gate, { actor: PLAYER, from })) return blocked()
    const to = exit.to
    // 那边有挡路的东西：走不过去。它有对付的办法就先出办法，没有就只说一句。
    const blocker = this.blockerAt(state, to)
    if (blocker) {
      const foe = this.world.things.get(blocker)
      // 旧存档可能把上一次扑击留到了走路界面。重新碰面时从对峙开始。
      if (blocker === 'char:grey_wolf') removeFact(state, `wolf_charged(${PLAYER})`)
      const strategies = this.strategiesFor(state, blocker)
      if (!strategies.length) {
        return note(exit.blocked ?? `往${DIRECTION_LABEL[direction] ?? direction}去${this.world.name(to)}的路被${foe?.name ?? blocker}挡住了。`)
      }
      state.ui = { mode: 'menu', frames: [{ kind: 'strategies', target: blocker }] }
      return note([
        exit.blocked ?? `往${DIRECTION_LABEL[direction] ?? direction}去${this.world.name(to)}的路被${foe?.name ?? blocker}挡住了。`,
        foe?.desc ?? '',
      ].filter(Boolean).join('\n'))
    }
    setValueFact(state, 'at', PLAYER, to)
    if (exit.ferry) setValueFact(state, 'at', exit.ferry, to)
    // 记下来过哪儿，规则/出口条件可以用 {"fact": "been(player, loc:x)"} 判断“重新来过”。
    if (!hasFact(state, `been(player, ${to})`)) addFact(state, `been(player, ${to})`)
    arrive(state, to)
    const target = this.world.things.get(to)
    // 是个人就算“在场”（睡着的人、动物也一样），不能列到“地上有”里去。
    const others = thingsAt(state, to).filter(id => id !== PLAYER && this.world.isCharacter(id))
    const lines = [`你往${DIRECTION_LABEL[direction] ?? direction}走到了${target?.name ?? to}。`]
    const greetings = []
    // 第一次见到一个人：他先开口招呼一句。
    // 招呼语是**在场的人对“你走进来”的反应**（不是路上别人说的话）：就和到达放在同一拍，
    // 不然它会被压到玩家下一个动作上，变成“我在看钥匙，铁匠突然跟我要打东西”（第 3 次试玩，真玩家报的）。
    let greeted = 0
    for (const id of others) {
      const person = this.world.things.get(id)
      if (!this.canGreet(state, id)) continue
      state.met[id] = true
      addFact(state, `met(${id})`)
      if (greeted++ < 2 && person?.greeting) greetings.push(`${person.name}：「${person.greeting}」`)
    }
    // 招呼语跟在场的人一起说，不另开一块：玩家读到的是“这里有人，他先开口了”。
    for (const line of greetings) lines.push(line)
    if (others.length) {
      const people = others.filter(id => this.world.isPerson(id))
      const othersSide = others.filter(id => !this.world.isPerson(id))
      if (people.length) lines.push(`${people.map(id => this.world.name(id)).join('、')}在这儿。`)
      if (othersSide.length) lines.push(`${people.length ? '旁边还有' : '这儿有'}：${othersSide.map(id => this.world.name(id)).join('、')}。`)
    }
    // “地上有”只列能拿走的东西；钉在这地方上的（井、王座、祭坛）不该像掉落物一样被列出来。
    const items = thingsAt(state, to).filter(id => id !== PLAYER && !this.world.isCharacter(id) && !this.world.things.get(id)?.fixed)
    if (items.length) lines.push(`地上有：${items.map(id => this.world.name(id)).join('、')}。`)
    // 把「从哪儿来」也交给这一拍：`advance` 靠它把**刚被你留在身后**的人和东西算进这一拍，
    // 所以「你走开时他在背后说一句」这种设计接得上（以前走路只发事件、不带 from，那种话永远没机会开口）。
    const out = this.advance(state, { events: [`${PLAYER}: move(to=${to}, from=${from})`], from })
    lines[0] += descOf(state, target)
    lines.push(...out.lines)
    return { step: true, text: lines.filter(Boolean).join('\n'), replies: out.replies }
  }

  /** 站着等一等：走一拍，时间往前走（有的门只有夜里才开）。 */
  doWait(state) {
    const place = this.world.things.get(whereIs(state, PLAYER))
    state.numbers['waited(player)'] = number(state, 'waited(player)') + 1
    const count = number(state, 'waited(player)')
    // 在这个地方等过几次（换个地方重新数）。
    const localKey = `waited(${place?.id ?? 'nowhere'})`
    state.numbers[localKey] = number(state, localKey) + 1
    const local = state.numbers[localKey]
    // 连着等十几次不能都说同一句：按“在这个地方等过几次”轮换说法，换个地方会重新从
    // 「你在X站了一会儿」开始。
    const waitLine = (local - 1) % WAIT_LINES.length
    const indoors = ['room', 'hall', 'corridor', 'stairs', 'inn', 'church', 'chapel', 'cave'].includes(place?.placeKind)
    const lines = [WAIT_LINES[indoors && waitLine === 4 ? 2 : waitLine](place?.name ?? '这儿')]
    // 人是会注意到自己的：身上有伤、天黑了、旁边有人。站久了不能一直只有“站着”。
    // 从这里往后的都是“填充句”（自我察觉 + 这一格的 wait）：如果这一拍有规则说了话，它们全让位。
    const genericStart = lines.length
    if (local % 3 === 2) {
      const hurt = number(state, 'health(player)') <= 3
      const night = hasFact(state, 'night(world)')
      const others = thingsAt(state, place?.id ?? '').filter(id => id !== PLAYER && this.world.isCharacter(id))
      const noticed = []
      if (hurt) noticed.push('伤口还在跳，一下一下的。')
      if (night && !hurt) noticed.push('夜里比白天听得见的东西多。')
      if (others.length) {
        const who = this.world.name(others[0])
        if (who === '你') noticed.push('有人在看你。')
        else noticed.push(...[`你没有走。${who}也没有。`, `${who}看了你一眼，又移开了。`, `你和${who}隔着一步站着，谁也没说话。`])
      }
      if (noticed.length) lines.push(noticed[Math.floor(local / 3) % noticed.length])
    }
    // 这个地方自己写了“站一会儿会看见什么”（data 里地方的 wait 字段）：
    // 第一次等的时候给，之后每三次再给一次——同一件小事连说十二遍就不是小事了。
    const here = place?.wait
    const waitIndex = lines.length
    if (here && (local - 1) % 3 === 0) {
      if (typeof here === 'string' && here.trim()) lines.push(here.trim())
      else if (Array.isArray(here) && here.length) lines.push(String(here[(local - 1) / 3 % here.length]).trim())
    }
    const out = this.advance(state, { events: [`${PLAYER}: wait(at=${place?.id ?? ''})`] })
    // 这一拍已经有人开口了（规则说了话），就别再插通用的“等一会儿看见的事”：
    // 两句话抢同一拍，玩家读到的是“他说了，又好像没说”。判据是**这一拍有没有人说话**，
    // 不是“这一格有没有人”——客栈、广场、大厅都有人，那些通用句仍然有用。
    if (lines.length > genericStart && out.lines.length) {
      lines.length = genericStart
    }
    return {
      step: true,
      text: [...lines, ...out.lines].filter(Boolean).join('\n'),
      replies: out.replies,
    }
  }

  doSay(state, line, listener) {
    const sentence = this.render.readLine(line, { speaker: PLAYER, listener })
    const spoken = sentence ? this.render.sentenceText(sentence, PLAYER, listener) : line
    const out = this.advance(state, { said: { line, by: PLAYER, to: listener }, listener })
    // 一句话说完了就回到这个人的菜单（说话 / 给东西 / 打量 / 取消），
    // 不要再停在句型列表上——想再说一句再点一次“说话”，想走的人只按一次取消。
    const ui = state.ui
    const frames = ui?.frames
    if (frames?.length) {
      const top = frames[frames.length - 1]
      if (top.kind === 'talk') {
        frames.pop()
        ui.mode = frames.length ? 'menu' : 'walk'
        if (!frames.length) ui.frames = undefined
      }
    }
    return { step: true, text: [spoken, ...out.lines].filter(Boolean).join('\n'), said: line, replies: out.replies }
  }

  takeMenuEntry(state, ui, target, entry) {
    if (entry.opens === 'talk') {
      ui.frames.push({ kind: 'talk', target, listener: target, draft: [] })
      ui.mode = 'talk'
      return note('你想说什么？')
    }
    if (entry.opens === 'pick_held_item') {
      const frame = { kind: 'pick', target, then: entry.then, pick_trait: entry.pick_trait }
      ui.frames.push(frame)
      return note(this.heldChoices(state, frame).length ? '用哪一样？' : '你手上什么也没有。')
    }
    if (entry.opens === 'list_contents' || entry.opens === 'contents') {
      const found = this.contentsOf(state, target)
      if (!found.length) {
        // 空容器不能永远只说同一句“里面是空的。”（a3 的试玩 14：井桶连点两次，两次一模一样）。
        // 和 `$target.desc` 那条共用一套“第几眼”的判断：第一次空的，第二次用容器自己的 `text`，
        // 第三遍起兜底。没有第二层就一直在“空的”和兜底之间换，别让玩家以为自己没点到。
        const thing = this.world.things.get(target)
        const desc = descOf(state, thing)
        const layer = textOf(state, thing) && textOf(state, thing) !== desc ? textOf(state, thing) : ''
        return note(this.secondEye(state, `contents|${target}`, '里面是空的。', layer, '里面还是空的。'))
      }
      ui.frames.push({ kind: 'contents', target })
      return note('里面有什么？')
    }
    if (entry.opens === 'strategies') {
      ui.frames.push({ kind: 'strategies', target })
      return note(`怎么对付${this.world.name(target)}？`)
    }
    if (entry.does) return this.runAction(state, ui, entry.does, PLAYER, target)
    return note('什么也没发生。')
  }

  /** 下级菜单选中了一样东西，再去做 then 那件事（给、开锁……）。 */
  runThing(state, ui, frame, then, target, picked) {
    if (!then) return note('什么也没发生。')
    const strategy = (this.world.behaviors.encounters?.[target] ?? []).find(item => (item.then ?? item.does) === then)
    if (strategy) return this.performStrategy(state, ui, target, strategy, picked)
    return this.runAction(state, ui, then, PLAYER, target, picked)
  }

  runAction(state, ui, name, actor, target, picked) {
    // 动作自己改的数值（changes 里的 add）要在玩家的字里说出来——
    // advance 只在“一拍”的开头记一次，而动作是在那一拍**之前**就改完了，所以它看不见。
    const from = whereIs(state, PLAYER)
    const statsBefore = this.playerStats(state)
    const outcome = this.executeAction(state, actor, name, { target, picked })
    if (outcome.blocked) return note(outcome.text)
    // 不花时间的动作（`free`：弯腰看一眼、跪下、摸一下石头）不算一“拍”，
    // 但**地方和在场的人照样要能回应它**——以前这里直接 return，等于这类动作永远挂不上规则。
    if (outcome.free) {
      if (!outcome.events?.length && !outcome.touched) return note(outcome.text)
      return this.runFree(state, outcome, name, target, from)
    }
    const grewByAction = this.growthLines(statsBefore, this.playerStats(state))
    const arrival = this.actionArrival(state, from)
    // 同一处、同一个观察动作做第二遍：重复的看不该替世界走钟（否则原地连点“打量”，
    // 夜里的计数、脚步、油灯烧尽会跟着响一条又一条——a2-72）。
    // 它仍然走一遍 `advance`：saw 规则照旧，只是 tick 规则不跑。
    const repeatedObservation = Boolean(target) && OBSERVE_ACTIONS.has(name) &&
      state.seen?.[`${name}|${target}`] !== undefined
    const out = this.advance(state, { events: outcome.events, from, touched: outcome.touched ?? target ?? null, noClock: repeatedObservation })
    // 规则可以当场退还礼物。只在对方确实收下唯一的耐用品后清除这一项愿望。
    if (name === 'give' && Number(this.world.things.get(picked)?.count ?? 1) === 1 &&
        !this.world.hasTrait(picked, 'food') && !this.world.hasTrait(picked, 'drink') &&
        hasFact(state, `holder(${picked}, ${target})`)) {
      removeFact(state, `wants(${target}, ${picked})`)
    }
    const lines = [outcome.text, arrival, ...grewByAction, ...out.lines].filter(Boolean)
    if (outcome.encounter === 'over' || arrival) this.closeMenu(ui)
    // 放下了：它已经不在你手上，菜单收掉（回到走路，地上能再看见它）。
    if (name === 'drop') this.closeMenu(ui)
    // 东西被拿走了（或者给了别人），它就不在这儿了：菜单不能还挂在原地，
    // 否则玩家会对着「拿起 / 打量」点一串“这个选项没了”，以为卡住了。
    if (!outcome.blocked && target && this.world.things.has(target) && target !== actor) {
      const here = whereIs(state, PLAYER)
      const current = lastFrame(ui)?.target
      const stillHere = thingsAt(state, here).includes(current) || (name !== 'take' && heldBy(state, PLAYER).includes(current))
      if (!stillHere) this.closeMenu(ui)
    }
    // 条件不够、根本没做成的事不算一拍。
    const text = lines.join('\n')
    return { step: !outcome.blocked, text, replies: out.replies, touched: target ?? null,
      repeat: this.noteObservation(state, name, target, text) }
  }

  /**
   * 记下「这一处、这个动作」做过了。第二遍如果世界没为它变（`choose` 里比事实和数字），就不花时间。
   *
   * 观察类（看/读/听…）**不比文字**：第二遍本来就常常短一截（`described` 会把描写收起来），那不是新东西。
   * 其它动作（「看看下面」「翻一翻」这种内容自己写的看/翻）要比文字——文字一模一样才说明这一遍什么也没多给。
   * 试玩里玩家连着点「看看下面」两遍、字完全相同，时辰却走了一小时，就是从这里漏出去的。
   */
  noteObservation(state, name, target, text) {
    if (!target) return false
    const seen = (state.seen ??= {})
    const key = `${name}|${target}`
    const previous = seen[key]
    const repeat = previous !== undefined && (OBSERVE_ACTIONS.has(name) || previous === text)
    seen[key] = text
    return repeat
  }

  takeStrategy(state, ui, target, strategy) {
    if (strategy.opens === 'pick_held_item' || strategy.then) {
      const frame = { kind: 'pick', target, then: strategy.then ?? strategy.does, pick_trait: strategy.pick_trait }
      ui.frames.push(frame)
      return note(this.heldChoices(state, frame).length ? '用哪一样？' : '你手上什么也没有。')
    }
    return this.performStrategy(state, ui, target, strategy)
  }

  performStrategy(state, ui, target, strategy, picked) {
    const action = strategy.does ?? strategy.then
    const from = whereIs(state, PLAYER)
    const healthBefore = number(state, 'health(player)')
    const statsBefore = this.playerStats(state)
    const outcome = this.executeAction(state, PLAYER, action, { target, picked, strategy })
    if (outcome.blocked) return note(outcome.text)
    if (outcome.free) {
      if (!outcome.events?.length && !outcome.touched) return note(outcome.text)
      return this.runFree(state, outcome, action, target, from)
    }
    const statsAfterAction = this.playerStats(state)
    const grewByAction = this.growthLines({ ...statsBefore, health: statsAfterAction.health }, statsAfterAction)
    const arrival = this.actionArrival(state, from)
    const out = this.advance(state, { events: outcome.events, from, touched: outcome.touched ?? target ?? null })
    const lines = [outcome.text, arrival, ...grewByAction].filter(Boolean)
    // 掉了血要说出来：状态栏的数字变了但一句话都不给，玩家不知道自己挨了打。
    const healthAfter = out.healthBeforeRecovery
    if (healthAfter < healthBefore) lines.push(`（你掉了 ${healthBefore - healthAfter} 点生命，还剩 ${healthAfter}。）`)
    else if (healthAfter > healthBefore) lines.push(`（你缓过来一些：生命 ${healthAfter}。）`)
    lines.push(...out.lines)
    if (outcome.encounter === 'over' || arrival) this.closeMenu(ui)
    return { step: !outcome.blocked, text: lines.join('\n'), replies: out.replies }
  }

  /**
   * 不花时间的动作也要走一遍“世界有没有看见”。
   *
   * `free` 以前等于“什么都不会发生”：动作文字照给，规则一条不跑、也不记账。
   * 结果是跪在平石上、把手伸进水里、摸那块石头——这些玩家最想被回应一下的动作，
   * 内容侧**无论怎么写都挂不上**（b1 试玩的「跪两次一模一样」就是这么来的）。
   * 现在：规则照跑（谁都可以对这个动作说一句话、设一个事实），只是**不走一格钟**。
   */
  runFree(state, outcome, name, target, from) {
    const out = this.advance(state, { events: outcome.events, from,
      touched: outcome.touched ?? target ?? null, noClock: true })
    const text = [outcome.text, ...out.lines].filter(Boolean).join('\n')
    return { step: false, text, replies: out.replies, touched: target ?? null,
      repeat: this.noteObservation(state, name, target, text) }
  }

  closeMenu(ui) {
    if (ui.mode === 'menu' || ui.mode === 'talk') {
      ui.mode = 'walk'
      ui.frames = undefined
    }
  }

  /**
   * 这一拍之后，还挂着的那一屏是不是已经对着空处了？
   *
   * 「说着话，那个人走了」会锁死界面：`heard` 反应里把人挪走（老鸦说完名字就往水边去、
   * 巴托被轰出去、怪物撤退），玩家那一屏还挂着「说话 / 给东西 / 打量 / 取消」，
   * 而人已经不在了——之后每一个操作都回「已离开当前场景」，退不出来（b1 撞到过）。
   * 这里不猜“他为什么走”，只看**这一屏的对象还在不在你这儿**：不在就把菜单收掉，
   * 并说一句人话，别让玩家对着空气点。
   */
  settleMenu(state) {
    const ui = state.ui
    if (!ui || (ui.mode !== 'menu' && ui.mode !== 'talk')) return null
    const frame = lastFrame(ui)
    const target = frame?.target ?? frame?.listener
    if (!target || target === PLAYER) return null
    // **挡路的那一场整条链都不算**：`strategies` 这一屏对着的是“挡在下一格的东西”（巨魔在桥那头、
    // 狼在林口），它本来就不该和你同处一格。以前只放过 `strategies` 这一帧本身，
    // 于是从这里往下点一层（`pick` 帧：用哪一样 / 用哪句话 / 硬闯用什么）——
    // **它的 target 还是那个挡路的人，而那个人不在你这儿**——于是刚开出来的选钱物菜单
    // 被这一层当场收掉，屏幕上只剩「用哪一样？」「戈姆走开了。」，铜币一枚没扣（a1 的试玩 48/50/51）。
    // 所以：**栈里只要有一帧是 `strategies`，整条链都不收**。
    if ((ui.frames ?? []).some(entry => entry.kind === 'strategies')) return null
    if (frame.kind === 'strategies') return null
    if (!this.world.things.has(target)) return null
    const here = whereIs(state, PLAYER)
    if (thingsAt(state, here).includes(target)) return null
    if (heldBy(state, PLAYER).includes(target)) return null
    // 东西被拿走、被人收走，和地方上的人走开是两回事，说法要分开。
    const words = this.world.isCharacter(target) ? `${this.world.name(target)}走开了。` : `${this.world.name(target)}不在这儿了。`
    this.closeMenu(ui)
    return words
  }

  actionArrival(state, from) {
    const to = whereIs(state, PLAYER)
    if (!to || to === from) return ''
    addFact(state, `been(${PLAYER}, ${to})`)
    arrive(state, to)
    return `你到了${this.world.name(to)}。`
  }

  // ---------- 做一件事 ----------

  /**
   * 做 behaviors 里的一件事。target 是对着的东西，picked 是选中拿着的东西，strategy 是敌人的一种办法。
   * 返回 { text, events: [事件字符串], encounter: 'over' | 'goes_on' | undefined }
   */
  executeAction(state, actor, name, { target, picked, strategy } = {}) {
    // 睡一觉：时间往前跳到第二天早上，伤好回来。挂在客栈、守湖人小屋这类地方，
    // 菜单项靠 shown_when 控制（比如 “在客栈里，而且老板娘认得你”）。
    if (name === 'rest' && !strategy) {
      const here = whereIs(state, PLAYER)
      const max = this.world.numbers.resources?.health?.max ?? 10
      const before = number(state, 'health(player)')
      const wasNight = hasFact(state, 'night(world)')
      state.numbers['health(player)'] = max
      // 跳到第二天早上八点（第 0 拍是第一天八点，24 拍一天）。外面还会再走一拍，所以减 1。
      const jump = (24 - (state.step % 24)) % 24 || 24
      state.step += jump - 1
      // “睡醒”和“天亮”是两件事：从夜里睡过去，天亮交给钟说；白天睡过去（跨了一整天），钟不会说，这里补一句。
      const wake = '你在' + this.world.name(here) + '睡了一觉。'
        + (before < max ? '身上的伤好了些。' : '')
        + (wasNight ? '' : '醒来时已经是第二天早上了。')
      return { text: wake, events: [`${actor}: rest(at=${here})`] }
    }
    // 放下是引擎自带的动作（数据里不用再定义），所以要在“动作表里有没有”之前处理。
    if (name === 'drop' && target && !strategy) {
      if (!heldBy(state, PLAYER).includes(target)) return { text: '你手上没有它。', events: [], blocked: true }
      if (this.world.things.get(target)?.fixed) return { text: `${this.world.name(target)}是钉在这儿的，搬不动。`, events: [], blocked: true }
      const here = whereIs(state, PLAYER)
      if (Number(this.world.things.get(target)?.count ?? 1) > 1) {
        const quantity = this.heldQuantity(state, target, PLAYER)
        state.numbers[`ground(${target})`] = (whereIs(state, target) === here ? this.groundQuantity(state, target) : 0) + quantity
        delete state.numbers[`held(${target}, ${PLAYER})`]
      }
      removeFact(state, `holder(${target}, ${PLAYER})`)
      setValueFact(state, 'at', target, here)
      return { text: `你把${this.world.name(target)}放在了${this.world.name(here)}。`, events: [`${actor}: drop(thing=${target})`] }
    }
    // 看看自己：四项属性 + 生命。数值要让玩家随时看得到，不然涨了也没意义。
    if (name === 'measure_self' && !strategy) {
      return { text: this.statSheet(state), events: [], free: true }
    }
    if (name === 'count' && !strategy) {
      const amount = heldBy(state, actor).includes(target)
        ? this.heldQuantity(state, target, actor)
        : this.groundQuantity(state, target)
      return { text: `${this.world.name(target)}×${amount}。`, events: [], free: true }
    }
    const definition = strategy ?? this.world.behaviors.actions?.[name]
    if (!definition) return { text: '这个选项现在没用了。', events: [], blocked: true }
    const vars = { actor, target, picked, here: whereIs(state, actor), targetAt: whereIs(state, target), outcome: null }
    if (definition.crossings) {
      vars.destination = definition.crossings[vars.here]
      if (!vars.destination) return { text: '这里不能渡河。', events: [], blocked: true }
    }
    const events = []

    // 钉在这地方上的东西（井、王座、祭坛）搬不走：别让人把井装进口袋。
    if (name === 'take' && target && this.world.things.get(target)?.fixed) {
      return { text: `${this.world.name(target)}是钉在这儿的，搬不动。`, events: [], blocked: true }
    }

    // 走动：给一个地方就走到那儿；给一个人（包括 player）就往那个人那里走一步。
    if (name === 'move' && target) {
      const destination = this.destinationOf(state, actor, target)
      if (!destination) return { text: '那里找不着。', events: [] }
      if (destination === whereIs(state, actor)) return { text: '', events: [] }
      setValueFact(state, 'at', actor, destination)
      const place = this.world.things.get(destination)
      return { text: `${this.world.name(actor)}走到了${place?.name ?? destination}。`, events: [`${actor}: move(to=${destination})`] }
    }

    for (const need of definition.needs ?? []) {
      if (!this.meets(state, need, vars)) {
        if (name === 'open' && this.isLocked(state, target)) {
          return { text: `${this.world.name(target)}还锁着。`, events: [], blocked: true }
        }
        // **别把 needs 的表达式念给玩家听。** 以前这里是「还不行：佩尔 拿着 税簿。」——
        // 玩家读到的是内部关系，不是眼前的事。能说人话的说人话，说不出的就只说到"不行"。
        // 内容想给一句自己的话，写 `blocked_text`（可以带 $target 这类变量）。
        const custom = definition.blocked_text
        if (custom) return { text: this.expandText(state, custom, vars) || '现在还不行。', events: [], blocked: true }
        const human = this.humanNeed(need, vars)
        return { text: human ?? '现在还不行。', events: [], blocked: true }
      }
    }

    let outcome = null
    let plan = { text: definition.text ?? '', changes: definition.changes ?? [] }
    if (definition.check) {
      const attributeName = definition.check.attribute
      const value = number(state, `${attributeName}(${actor})`)
      let bonus = 0
      for (const extra of definition.check.bonus ?? []) {
        if (this.meets(state, extra.when, vars)) bonus += extra.add
      }
      const dice = makeDice(state.dice)
      const rolled = rollCheck({ value, difficulty: this.difficultyOf(state, definition.check.difficulty), bonus }, dice, this.world.numbers)
      state.dice = dice.state
      outcome = rolled.outcome
      vars.outcome = `outcome:${outcome}`
      plan = definition.outcomes?.[outcome] ?? { text: '', changes: [] }
      plan = { ...plan, roll: rolled, attribute: attributeName }
    }

    if (name === 'take' && Number(this.world.things.get(target)?.count ?? 1) > 1 && whereIs(state, target)) {
      const previous = heldBy(state, actor).includes(target) ? this.heldQuantity(state, target, actor) : 0
      state.numbers[`held(${target}, ${actor})`] = previous + this.groundQuantity(state, target)
      delete state.numbers[`ground(${target})`]
      addFact(state, `holder(${target}, ${actor})`)
      setValueFact(state, 'at', target, null)
    } else {
      this.applyChanges(state, plan.changes ?? [], vars)
    }

    // 读过一样东西，世界要记住：“读过了”是玩家身上的一种状态，不只是那一拍里的一句话。
    // 没有它，“你后来再见他、他提起你读过”这类设计就做不了——当时不在场的人永远不知道。
    // 失败的那一档不算读过（没看成就是没看成）。
    if (target && outcome !== 'failure' && /^read/.test(name) && this.world.things.get(target)?.kind === 'item') {
      addFact(state, `read(${PLAYER}, ${target})`)
    }

    const event = plan.event ?? definition.event
    if (event) {
      const text = this.fillEvent(event, vars)
      if (text && !events.includes(text)) events.push(text)
    }
    // 菜单里的动作（`does` 指过来）也能“把人挪走”：`changes` 里有 move，但动作没写 event。
    // 以前这种移动**不发任何事件**——写规则的人用 `saw: "player: move(to=$self)"` 永远钩不到
    // （b4 的“推门进去”就撞在这上面）。凡是动作让玩家换了地方、又没有自己的事件，
    // 就补一条 move 事件：地方/在场的人能像走路一样看见“他进来了”。
    if (!events.length && actor === PLAYER && name !== 'move' && vars.here) {
      const moved = whereIs(state, PLAYER)
      if (moved && moved !== vars.here) events.push(`${PLAYER}: move(to=${moved})`)
    }

    const lines = []
    // 一件事做完要显出来的字，按顺序找：
    //   1. 行为自己写的 show（可以取 $target.desc / $target.text）
    //   2. 行为自己的 text / 判定结果里的 text
    //   3. 不改世界的事（读、看、闻、掂这类）：把东西的描写说出来
    //   4. 都还没有：按动作名给一句（“你拿起了铁锤。”），绝不能是一片空白
    const show = plan.show ?? definition.show
    // `show` 展开成空串时要**接着往下落**：东西没有那段字，不等于这一拍没有话说。
    // 内容那边会给共用动作写 `"show": "$target.text"`——有字就显示，没字退到兜底句。
    // 停在空上，玩家就得到“什么都发生了、什么都没看见”；而兜底句里至少还有对象名。
    // 另外 `show: "$target.desc"`（往下看、看里面）：第二遍给 `text`，第三遍起给兜底句，
    // 不要再重复同一段（a3 的试玩 14：井桶连点两次，两次「里面是空的」）。
    let shown = show ? this.expandText(state, show, vars) : ''
    if (shown && String(show).trim() === '$target.desc' && this.__noEyeFix !== false) {
      const thing = this.world.things.get(target)
      const desc = descOf(state, thing)
      const layer = thing?.text && thing.text !== desc ? thing.text : ''
      shown = this.secondEye(state, `${name}|${target}`, shown, layer)
    }
    if (shown) {
      lines.push(shown)
    } else if (plan.text) {
      lines.push(interpolate(plan.text, vars, this.world))
    } else if (OBSERVE_ACTIONS.has(name) && this.describeTarget(state, name, target, lines)) {
      // 看、读、闻、掂这类：把东西的描写说出来
    } else {
      // 没有新的一层了：别每一眼都回一句一模一样的“你看了看X。”（a1 的试玩 18）。
      // 按第几眼换一句，但**名字必须留着**——兜底句没有名字，基础检查就认不出看的是谁。
      const flat = OBSERVE_ACTIONS.has(name) && target ? this.lookAgainLine(state, `${name}|${target}`, target) : null
      lines.push(...(flat ? [flat] : this.actionWords(name, vars, definition)))
      if (OBSERVE_ACTIONS.has(name)) this.describeTarget(state, name, target, lines)
    }
    if (plan.roll) lines.push(`（掷出 ${plan.roll.total}，难度 ${plan.roll.difficulty}：${RESULT_TEXT[outcome]}）`)
    return { text: lines.join('\n'), events, encounter: plan.encounter, touched: target ?? null, free: definition.free === true }
  }

  /**
   * 加一个数。**属性封顶**（numbers/base.json 的 attribute_range），资源按 resources.max 封顶，
   * 其余（拿了几个、来过几次、钟点）照加。
   * 没有上限的话，一个动作做成两次就涨两点，玩久了会涨到没有意义——而“涨过头”比“涨不起来”更难查。
   */
  bumpNumber(state, name, of, by) {
    const key = `${name}(${of})`
    const before = state.numbers[key] ?? 0
    let next = before + (Number(by) || 0)
    const numbers = this.world.numbers ?? {}
    const range = numbers.attribute_range
    if (numbers.attributes?.[name] && range) {
      next = Math.max(range.min ?? 0, Math.min(range.max ?? 5, next))
    } else if (numbers.resources?.[name]) {
      next = Math.max(0, Math.min(numbers.resources[name].max ?? 10, next))
    }
    state.numbers[key] = next
    return next - before
  }

  /**
   * 一个判定动作现在的难度。可以是一个数，也可以按阶段给：
   * `{ "default": 8, "cause": 10, "method": 12 }`——**到了那个阶段就用它，之后一直用它**，
   * 直到更靠后的阶段又给了一个。这样加阶段时不用回头改每一个关口。
   */
  difficultyOf(state, difficulty) {
    if (typeof difficulty === 'number') return difficulty
    if (!difficulty || typeof difficulty !== 'object') return 8
    const stages = this.world.story?.stages ?? []
    const now = stages.findIndex(stage => stage.id === state.stage)
    let value = difficulty.default ?? 8
    let best = -1
    for (const [key, number] of Object.entries(difficulty)) {
      if (key === 'default' || typeof number !== 'number') continue
      const index = stages.findIndex(stage => stage.id === key)
      if (index < 0 || index > now || index < best) continue
      best = index
      value = number
    }
    return value
  }

  /** 玩家的四项属性 + 生命。涨了多少、现在多少，都从这一处读。 */
  playerStats(state) {
    const stats = {}
    for (const key of GROWABLE) stats[key] = number(state, `${key}(${PLAYER})`)
    stats.health = number(state, `health(${PLAYER})`)
    return stats
  }

  /** 看自己：玩家菜单里的那一项。简单、能看懂，不用术语。 */
  statSheet(state) {
    const stats = this.playerStats(state)
    const line = GROWABLE.map(key => `${STAT_TEXT[key].name} ${stats[key]}`).join('　')
    const max = this.world.numbers.resources?.health?.max ?? 10
    const why = GROWABLE.map(key => `${STAT_TEXT[key].name}${STAT_TEXT[key].what}`).join('，')
    return [
      '你把眼下的自己过了一遍。',
      line + '　生命 ' + stats.health + '/' + max,
      why + '。',
    ].join('\n')
  }

  /** 前后一比：涨了、掉了，各给一句人话。数值变化不能是无声的。 */
  growthLines(before, after) {
    const lines = []
    for (const key of [...GROWABLE, 'health']) {
      const delta = (after[key] ?? 0) - (before[key] ?? 0)
      if (!delta) continue
      const words = STAT_TEXT[key]
      if (delta > 0) lines.push(`（${delta > 1 ? words.much : words.some}）`)
      else lines.push(`（${words.down}）`)
    }
    return lines
  }

  /** 把 $target.desc、$picked.text 这类写法换成世界里的字。 */
  expandText(state, template, vars) {
    return String(template).replace(/\$(\w+)(?:\.(\w+))?/g, (_, key, attribute) => {
      const id = vars[key]
      if (id === undefined || id === null) return ''
      if (!attribute) return this.world.name(String(id))
      const thing = this.world.things.get(String(id))
      if (attribute === 'desc') return descOf(state, thing)
      // 第二层字（text）和 desc 是同一件东西的两层，同一道 descWhen 闸门管两层——
      // 内容写 `"show": "$target.text"` 时也不能例外（b1 报的“人被带走还在说湖边的水声”）。
      if (attribute === 'text') return textOf(state, thing)
      const value = thing?.[attribute]
      return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
    })
  }

  /**
   * “看看这东西”类的写法：只是看、读、闻、掂，不改世界，就把这东西的描写说出来。
   * 说出了东西返回 true。
   */
  describeTarget(state, name, target, lines) {
    if (!target) return false
    const definition = this.world.behaviors.actions?.[name]
    if (definition?.check || (definition?.changes ?? []).length) return false
    const thing = this.world.things.get(target)
    if (!thing) return false
    const second = textOf(state, thing)
    const reading = String(name).startsWith('read') && second
    // 有专门的阅读或聆听动作时，打量只显示外观。
    if (name === 'look' && ['readable', 'bell', 'spirit'].some(trait => thing.traits.includes(trait))) {
      const description = descOf(state, thing)
      if (!description) return false
      ;(state.described ??= {})[target] = true
      lines.push(description)
      return true
    }
    // 打开过这个人的菜单、已经把 desc 报给玩家了：再“打量”就别重复同一段，
    // 只给新的那一层（手边的活、上面的字）。
    const described = (state.described ??= {})
    // 打量时只补一次第二层。主动阅读时可以重看原文。
    const shownText = (state.textShown ??= {})
    // 菜单一打开就已经报过 desc 了：之后不管点哪个“打量/凑近看/试脉搏”，都只给新的那一层。
    // （以前只对 `look` 生效，所以国王那六格每点一格都把那张脸重印一遍。）
    const alreadyDescribed = described[target] === true
    const parts = []
    if (!alreadyDescribed) {
      const description = descOf(state, thing)
      parts.push(reading ? thing.text : description)
      const other = reading ? description : thing.text
      if (other && other !== parts[0]) parts.push(other)
      if (parts.includes(thing.text)) shownText[target] = true
    } else if (reading || (thing.text && thing.text !== thing.desc && shownText[target] !== true)) {
      parts.push(thing.text)
      shownText[target] = true
    }
    const body = parts.filter(Boolean).join('\n')
    described[target] = true
    if (!body) return false
    lines.push(body)
    return true
  }

  /**
   * 一条 unmet need 的人话版本。**把条件反过来念**：需要「他拿着」，没满足就是「他手上没有」。
   * 只说能确定的那几种，剩下的返回 null（调用方给一句笼统的）。
   * 判据：这句话要能在不知道规则表的情况下被玩家理解，而且不泄漏谓词。
   */
  humanNeed(need, vars = {}) {
    const positive = need?.fact ?? need
    if (typeof positive !== 'string') return null
    const fill = text => String(text).replace(/\$(\w+)/g, (_, key) => this.world.name(vars[key]) ?? key).trim()
    const text = fill(positive)
    // **id 不能出现在玩家眼前**（b6 撞到过「你手上没有item:tally_stone。」）：一律换成名字。
    const name = key => this.world.name(String(key).trim())
    const shapes = [
      [/^(\S+) 拿着 (\S+)$/, m => `${m[1]}手上没有${m[2]}`],
      [/^(\S+) 不在别人手上$/, m => `${m[1]}现在在别人手上`],
      [/^(\S+) 没锁$/, m => `${m[1]}锁着`],
      [/^(\S+) 锁着$/, m => `${m[1]}没有锁`],
      [/^(\S+) 是 (\S+) 的钥匙$/, m => `${m[1]}不是${m[2]}的钥匙`],
      [/^holder\(([^,]+), player\)$/, m => `你手上没有${name(m[1])}`],
      [/^holder\(([^,]+), ([^)]+)\)$/, m => `${name(m[2])}手上没有${name(m[1])}`],
      [/^at\(player, (loc:[^)]+)\)$/, m => `得先去${name(m[1])}`],
      [/^at\(([^,]+), (loc:[^)]+)\)$/, m => `${name(m[1])}不在${name(m[2])}`],
      [/^locked\(([^)]+)\)$/, m => `${name(m[1])}锁着`],
    ]
    for (const [pattern, say] of shapes) {
      const match = pattern.exec(text)
      if (match) return `${say(match).trim()}。`
    }
    return null
  }

  /** 一件事做完了，至少给玩家一句话：你拿起了铁锤。/ 格里姆把铜币给了你。 */
  actionWords(name, vars, definition) {
    const actor = vars.actor
    const who = actor === PLAYER ? '你' : this.world.name(actor)
    const thing = id => (id === undefined || id === null ? '东西' : this.world.name(String(id)))
    const target = thing(vars.target)
    const picked = vars.picked ? thing(vars.picked) : target
    switch (name) {
      case 'take': return [`${who}拿起了${target}。`]
      case 'look': return [`${who}看了看${target}。`]
      case 'drop': return [`${who}放下了${target}。`]
      case 'give': return [`${who}把${this.giftLabel(vars.picked)}给了${target}。`]
      case 'open': return [`${who}打开了${target}。`]
      case 'close': return [`${who}关上了${target}。`]
      case 'unlock': return [`${who}用${picked}开了${target}的锁。`]
      case 'force': return [`${who}去撞${target}。`]
      case 'eat': return [`${who}吃了${target}。`]
      case 'drink': return [`${who}喝了${target}。`]
      case 'read': return [`${who}读了${target}上的字。`]
      case 'light': return [`${who}点着了${target}。`]
      case 'pet': return [`${who}摸了摸${target}。`]
      case 'peer_face': return [`${who}凑近看了看${target}的脸。`]
      case 'check_pulse': return [`${who}试了试${target}的脉搏。`]
      case 'hold_hand': return [`${who}把手放在了${target}手上。`]
      case 'call_name': return [`${who}低声叫了${target}一声。`]
      case 'ring_bell': return [`${who}敲响了${target}。`]
      default: {
        const meaning = String(definition?.meaning ?? '').split(/[，。；]/)[0]
        if (meaning && meaning.length <= 8) return [`${who}${meaning}。`]
        return [`${who}做完了${target ? `${target}这件事` : '这件事'}。`]
      }
    }
  }

  fillEvent(template, vars) {
    return template.replace(/\$(\w+)/g, (_, key) => {
      const value = vars[key]
      return value === undefined || value === null ? '' : String(value)
    }).replace(/\s*,\s*\)/g, ')')
  }

  /**
   * 叠着的东西（数据里写 `"count": 3` 的铜币）只要走一个：
   * “给你一枚铜币”和“把整叠给你”是两件事。收下的人拿到一个（`holder` 事实加上），
   * 原主手上减一个；减到 0 才真的交出去。
   * 返回 true 表示“已经按逐个转移处理过了”，调用方别再走整件转移。
   */
  giveOneUnit(state, id, receiver, actor) {
    const thing = this.world.things.get(id)
    const total = Number(thing?.count ?? 1) || 1
    if (total <= 1 || !receiver) return false
    const from = heldBy(state, actor).includes(id) ? actor : holderOf(state, id)
    if (!from) return false
    if (from === receiver) return true
    const mine = heldCount(state, id, from) || total
    const theirs = heldCount(state, id, receiver)
    if (mine <= 1) {
      // 只移除这位持有者，其他人手里的同类物品不受影响。
      removeFact(state, `holder(${id}, ${from})`)
      delete state.numbers[`held(${id}, ${from})`]
    } else {
      state.numbers[`held(${id}, ${from})`] = mine - 1
    }
    state.numbers[`held(${id}, ${receiver})`] = theirs + 1
    // 两个人都拿着这“一样东西”的两个副本：`holder` 事实可以同时成立。
    addFact(state, `holder(${id}, ${receiver})`)
    return true
  }

  giftLabel(id) {
    const name = this.world.name(id)
    return Number(this.world.things.get(id)?.count ?? 1) > 1 ? `${name}×1` : name
  }

  heldQuantity(state, id, who) {
    return heldCount(state, id, who) || Number(this.world.things.get(id)?.count ?? 1)
  }

  groundQuantity(state, id) {
    return state.numbers[`ground(${id})`] ?? Number(this.world.things.get(id)?.count ?? 1)
  }

  /** 手上这样东西显示成什么：几个人手上各有几个，就显示玩家手上那个数。 */
  heldLabel(state, id) {
    const thing = this.world.things.get(id)
    const total = Number(thing?.count ?? 1) || 1
    if (total <= 1) return this.world.name(id)
    const mine = this.heldQuantity(state, id, PLAYER)
    return mine > 1 ? `${this.world.name(id)}×${mine}` : this.world.name(id)
  }

  applyChanges(state, changes, vars) {
    for (const change of changes) {
      const of = this.substitute(change.of, vars)
      if (change.set !== undefined) {
        const value = this.substitute(change.to, vars)
        if (change.set === 'holder' && this.giveOneUnit(state, of, value, vars.actor)) {
          // 叠着的东西（铜币×3）只走了一个，剩下的还在原主手上：这里已经处理完了。
          continue
        } else if (change.set === 'at' || change.set === 'holder') setValueFact(state, change.set, of, value)
        else setFlag(state, change.set, of, value !== false && value !== 'false')
        // 拿在手上的东西不在地上：holder 成立就把 at 抹掉。
        // 不然它既在“这儿有什么”里、又在玩家手上，菜单也还留在原地。
        if (change.set === 'holder' && value !== undefined && value !== null && value !== '') {
          for (const fact of [...state.facts]) {
            if (fact.startsWith(`at(${of}, `)) removeFact(state, fact)
          }
        }
      } else if (change.add !== undefined) {
        // `once: "名字"`：同一件事只算一次。第二次以后不再加，也不再播报。
        // 没有它的话，一个能重复做的动作（蹚水、翻墙、划船）会把属性一口气顶到上限。
        const guard = change.once ? `grew(${of || vars.actor || PLAYER}, once:${this.substitute(change.once, vars)})` : null
        if (guard && hasFact(state, guard)) continue
        if (change.add === 'held') {
          // 修改某一个持有者的数量。奖励不会从另一个持有者手里拿走东西。
          const owner = this.substitute(change.to, vars) ?? vars.actor
          const fact = `holder(${of}, ${owner})`
          const key = `held(${of}, ${owner})`
          const current = hasFact(state, fact) ? this.heldQuantity(state, of, owner) : 0
          const quantity = current + change.by
          if (quantity > 0) {
            state.numbers[key] = quantity
            addFact(state, fact)
          } else {
            delete state.numbers[key]
            removeFact(state, fact)
          }
        } else {
          this.bumpNumber(state, change.add, of || vars.actor, change.by)
        }
        if (guard) addFact(state, guard)
      } else if (change.move !== undefined) {
        // 一件动作把做它的人挪走：翻墙、钻地道、被抬进去。
        // 不写 of 就是动作者自己；写 of 就是别人（被押走）。
        // 手上的东西不用动：`holder(东西, 人)` 说的是“在他身上”，人走到哪儿它跟着。
        setValueFact(state, 'at', of || vars.actor || PLAYER, this.substitute(change.move, vars))
      } else if (change.now !== undefined) {
        this.changeFact(state, this.substitute(change.now, vars))
      }
    }
  }

  changeFact(state, fact) {
    if (fact.startsWith('not ')) removeFact(state, fact.slice(4))
    else {
      const ending = ENDING.exec(fact)?.[1]
      if (ending) setValueFact(state, 'ending', 'story:main', `ending:${ending}`)
      else addFact(state, fact)
    }
  }

  syncEnding(state) {
    const ending = endingOf(state)
    if (ending && state.facts.filter(fact => ENDING.test(fact)).length > 1) {
      setValueFact(state, 'ending', 'story:main', `ending:${ending}`)
    }
    state.ending = ending
  }

  substitute(value, vars) {
    if (typeof value !== 'string') return value
    return value.replace(/\$(\w+)/g, (_, key) => (vars[key] === undefined ? '' : String(vars[key])))
  }

  isLocked(state, target) {
    const lock = this.world.things.get(target)?.state
    if (lock?.unlockedAtNight && (hasFact(state, 'night(world)') || hasFact(state, `open(${target})`))) return false
    return hasFact(state, `locked(${target})`)
  }

  /** 条件：结构化的 {fact}、{compare}，或者 behaviors 里的中文字串。 */
  meets(state, condition, vars) {
    if (typeof condition === 'object' && condition !== null) {
      // 「或者」：付过钱、或者他欠你人情——两条路都该通。
      // 「而且」写出来是为了把一组条件当一条用，免得数据里到处重复。
      if (condition.any !== undefined) return (condition.any ?? []).some(item => this.meets(state, item, vars))
      if (condition.all !== undefined) return (condition.all ?? []).every(item => this.meets(state, item, vars))
      if (condition.not !== undefined) return !this.meets(state, condition.not, vars)
      if (condition.fact !== undefined) {
        let text = this.substitute(condition.fact, vars)
        const negative = text.startsWith('not ')
        if (negative) text = text.slice(4)
        const lock = /^locked\(([^)]+)\)$/.exec(text)
        const has = lock ? this.isLocked(state, lock[1]) : hasFact(state, text)
        return negative ? !has : has
      }
      if (condition.compare !== undefined) {
        const of = this.substitute(condition.of ?? 'world', vars)
        const value = number(state, `${condition.compare}(${of})`)
        return COMPARE[condition.op]?.(value, condition.to) ?? false
      }
      return true
    }
    if (typeof condition !== 'string') return true
    const text = this.substitute(condition, vars)
    const actor = vars.actor
    const target = vars.target
    const picked = vars.picked
    if (/^\S+ 拿着(?: \S+)?$/.test(text)) return heldBy(state, actor).includes(text.split(' ')[2] ?? picked ?? target)
    if (/拿着武器$/.test(text)) return heldBy(state, actor).some(id => this.world.hasTrait(id, 'weapon'))
    if (/没锁$/.test(text)) return !this.isLocked(state, target)
    if (/锁着$/.test(text)) return this.isLocked(state, target)
    if (/关着$/.test(text)) return !hasFact(state, `open(${target})`)
    if (/开着$/.test(text)) return hasFact(state, `open(${target})`)
    if (/在打盹$/.test(text)) return hasFact(state, `dozing(${target})`)
    if (/不在别人手上$/.test(text)) {
      const holder = holderOf(state, target)
      return !!whereIs(state, target) || holder === null || holder === actor
    }
    if (/是值钱的东西$/.test(text)) return this.world.hasTrait(picked, 'valuable') || this.world.hasTrait(picked, 'money')
    if (/是.*的钥匙$/.test(text)) return hasFact(state, `key(${picked}, ${target})`)
    if (text.startsWith('not ')) return !hasFact(state, text.slice(4))
    if (/^\w+\(/.test(text)) return hasFact(state, text)
    return true
  }

  // ---------- 一拍 ----------

  /**
   * 世界走一拍：玩家的事生效 → 在场的人记住 → 每个人按规则反应（最多一条）→ 没反应过的看 tick 规则。
   * 返回 { lines: [给玩家看的文字], replies: [{by, sentence}] }
   */
  advance(state, { events = [], said = null, listener = null, touched = null, from = null, noClock = false } = {}) {
    // `noClock`：有些动作不花时间（`free`，比如弯下腰看一眼、跪下、摸一下石头）。
    // 不花时间不等于世界看不见它——**地方和在场的人照样可以回应**，只是这一下不算一“拍”。
    if (!noClock) state.step += 1
    const clockNote = noClock ? null : this.clockStep(state)
    const here = whereIs(state, PLAYER)
    const present = this.presentCharacters(state, here)
    // 在场的所有角色（动物、灵体、睡着的人也算）：它们的规则照样要吃事件——
    // 给狗一块面包、把戒指放在祭坛上，都不是“跟人说话”，但都要有人（或者那地方）反应。
    const onArrival = thingsAt(state, here)
    const onDeparture = from && from !== here ? thingsAt(state, from) : []
    const presentAll = [...new Set([...onArrival, ...onDeparture])]
      .filter(id => id !== PLAYER && this.world.isCharacter(id))
    const lines = []
    const replies = []
    // 上一拍走进来时见到的人，这一拍才开口招呼——走路那一步只有“到了、看见谁、地上有什么”。
    const moving = events.length === 1 && /^player: move\(/.test(String(events[0]))
    const pendingGreeting = state.pendingGreetings
    if (pendingGreeting?.ids?.length) {
      if (pendingGreeting.skip) {
        // 正在走的那一拍：不念。
        delete pendingGreeting.skip
      } else if (!moving && pendingGreeting.from < state.step) {
        // 一次最多念两个人：连着走了三格，不能让三个人挤在同一拍里说话。
        // 剩下的留着，下一拍再开口——**迟一拍，但不丢。**
        const speaking = pendingGreeting.ids.slice(0, 2)
        for (const id of speaking) {
          const person = this.world.things.get(id)
          if (person?.greeting) lines.push(`${person.name}：「${person.greeting}」`)
        }
        const rest = pendingGreeting.ids.slice(speaking.length)
        if (rest.length) pendingGreeting.ids = rest
        else delete state.pendingGreetings
      }
    }
    // 一拍的开始和结束各看一次自己的数：不管是动作、规则还是剧情让它涨的，玩家都得听到一声。
    const statsAtStart = this.playerStats(state)

    const remember = (who, entry) => {
      const memory = state.memory[who] ?? (state.memory[who] = [])
      memory.push(entry)
      if (memory.length > MEMORY_LIMIT) memory.splice(0, memory.length - MEMORY_LIMIT)
    }

    const listeners = new Set([...presentAll, listener, ...(said ? [listener] : [])].filter(Boolean))
    for (const event of events) {
      for (const who of listeners) remember(who, { step: state.step, saw: event })
    }
    if (said) {
      for (const who of listeners) {
        if (who === said.by) continue
        remember(who, { step: state.step, said: said.line, by: said.by, to: said.to })
      }
    }

    const world = { traits: this.traitsMap(), facts: state.facts, numbers: state.numbers, memory: state.memory, step: state.step }
    const order = [...presentAll]
    // 这一拍被作用的那件东西也要跑自己的规则：读一块碑、撬一道门、砸一样东西，
    // “东西”本身能不能有反应？能——它得是见证者。只加东西，不加人（人和在场的那批重复）。
    if (touched && this.world.things.get(touched)?.kind !== 'char' && !order.includes(touched)) order.push(touched)
    if (said && listener && order.includes(listener)) {
      order.splice(order.indexOf(listener), 1)
      order.unshift(listener)
    }
    const witnesses = new Set([...order, here])
    // 标了 active 的人在远处仍会处理定时规则。目击反应只在现场触发。
    for (const person of this.world.people) {
      if (person.id === PLAYER || order.includes(person.id)) continue
      const active = person.active || (person.activeWhen && this.meets(state, person.activeWhen, { actor: person.id }))
      if (active) order.push(person.id)
    }
    // 玩家脚下的这一格也可以吃规则（`who: "loc:lake_altar"`）：玩家放下的一样东西、
    // 站在这儿等的一拍，都能挂到地方上，不必非得有个人在旁边看着。
    if (here && this.world.things.get(here)?.kind === 'loc' && !order.includes(here)) order.push(here)

    // 传话：一个角色把话说给在场的另一个角色听，那个人可以当场接一句。
    // 只接一层（接到话的人再引出的话不再往下传），否则两个角色会一直互相回。
    const pending = []
    const reacted = new Set()
    // 这一拍**真的对玩家开了口**的人（不是"规则响了"，是"说出了字"）。
    // 只有他们才在 wanderStep 里被留住：一个每拍都在悄悄设标记的人不该被冻在原地。
    const spoke = new Set()
    // 这一拍是不是“玩家只走了一步”：走路那一步，屏幕只该出现这一格、这条路、这个世界。
    // 别人说的**话**（有台词的 say）不进来——讲话是下一拍的事；旁白/动作（他抬头）可以进来。
    const travelling = events.length === 1 && /^player: move\(/.test(String(events[0]))
    const context = { here, lines, replies, remember, listeners, pending, depth: 0, travelling }

    for (const self of order) {
      let reaction = null
      if (said && self === listener) {
        reaction = chooseRule(this.compiled.rules, self, { kind: 'heard', by: said.by, line: said.line }, world, this.world.grammar, this.factsIndexFor(state))
      }
      if (!reaction && witnesses.has(self)) {
        for (const event of events) {
          reaction = chooseRule(this.compiled.rules, self, { kind: 'saw', event }, world, this.world.grammar, this.factsIndexFor(state))
          if (reaction) break
        }
      }
      if (!reaction && !noClock) {
        // `tick` 是“一拍过去了”。`free` 的动作不花时间，所以它不该替世界走钟：
        // 否则站在原地连点几下“打量”，夜里的定时规则会一条接一条地响（a2-72）。
        // 但事件（`saw`）和记忆照旧——世界看得见你弯下腰，只是时间没动。
        reaction = chooseRule(this.compiled.rules, self, { kind: 'tick' }, world, this.world.grammar, this.factsIndexFor(state))
      }
      if (!reaction) continue
      reacted.add(self)
      const linesBefore = lines.length
      const repliesBefore = replies.length
      for (const effect of reaction.then) {
        this.takeEffect(state, effect, self, context)
      }
      // 真的说出了字，才算「这一拍他在跟我说话」
      if (lines.length > linesBefore || replies.length > repliesBefore) spoke.add(self)
      world.facts = state.facts
      world.numbers = state.numbers
    }

    // 接到话的人的反应：一层就够，最多三个人接。
    let chained = 0
    while (pending.length && chained < 3) {
      const job = pending.shift()
      if (reacted.has(job.self)) continue
      const reaction = chooseRule(this.compiled.rules, job.self, job.trigger, world, this.world.grammar, this.factsIndexFor(state))
      if (!reaction) continue
      reacted.add(job.self)
      const linesBefore = lines.length
      const repliesBefore = replies.length
      chained++
      for (const effect of reaction.then) {
        this.takeEffect(state, effect, job.self, { ...context, depth: 1 })
      }
      if (lines.length > linesBefore || replies.length > repliesBefore) spoke.add(job.self)
      world.facts = state.facts
      world.numbers = state.numbers
    }

    // 说的话必须有人接：没人接就补一句（内容相关，保证不同的话有不同的回答）。
    if (said) this.reflect(state, said, listener, present, replies, remember)

    this.wanderStep(state, present, lines, remember, this.engagedThisTick(state, { events, said, listener, touched, spoke }))
    this.closeStaleUi(state, lines)

    const stageNote = this.storyStep(state, { events, saidLines: replies.map(reply => reply.sentence) })
    // 段推进的那几句是**这个世界**在说，不是刚开口的那个人在说（a1 复现的 r5 Ia096b45f：
    // 塞维尔寒暄完，紧跟着一句「往北的那条路，今天有人走」，读起来像他一个人说完了两件事）。
    // 次序不动——段是这一下动作推出来的，世界的旁白不该跑在动作前面；但它要自成一段：前面空一行。
    // 不写 push('')：好几处 join 前面有 .filter(Boolean)，空串会被吃掉。
    if (stageNote) lines.push(`\n${stageNote}`)

    if (clockNote) lines.push(clockNote)

    const statsAfter = this.playerStats(state)
    const healthBeforeRecovery = number(state, 'health(player)')
    const down = this.checkDown(state)
    if (down) lines.push(down)

    lines.push(...this.growthLines(statsAtStart, statsAfter))

    return { lines, replies, healthBeforeRecovery }
  }

  /** 同一动作、同一样东西的第几眼：1 = 第一层（动态展开的那段），2 = 第二层（`text`），3+ = 兜底。
   *  `show: "$target.desc"` 的动作（往下看、看里面）以前每一遍都是同一段——a3 试玩 14 里
   *  井桶连点两次一字不差。这里按“动作 + 对象”记次数，换个对象重新算。 */
  secondEye(state, key, first, second, fallback = '还是那样。') {
    const seen = (state.eyeLooks ??= {})
    const count = seen[key] ?? 0
    seen[key] = count + 1
    if (count === 0) return first
    if (count === 1 && second) return second
    return fallback
  }

  /** 同一处看到第几眼都没有新东西时的兜底句：按次数换一句，名字留在句子里。 */
  lookAgainLine(state, key, target) {
    const name = this.world.name(target)
    const seen = (state.eyeLooks ??= {})
    const count = (seen[key] ?? 0) + 1
    seen[key] = count
    if (count <= 1) return `你看了看${name}。`
    const lines = [
      `你多看了${name}一会儿。`,
      `你没有从${name}身上看出更多。`,
      `${name}还是那样。`,
      `你把目光从${name}身上移开，又移回去。`,
    ]
    return lines[(count - 2) % lines.length]
  }

  /**
   * 生命见底：不是游戏结束，是付出代价——昏过去，醒在起点，伤好一半。
   * 从不把人扔到远处、也不没收东西。
   */
  checkDown(state) {
    if (number(state, 'health(player)') > 0) return null
    const home = this.world.data.respawn ?? this.world.data.start
    setValueFact(state, 'at', PLAYER, home)
    const max = this.world.numbers.resources?.health?.max ?? 10
    state.numbers['health(player)'] = Math.max(3, Math.round(max / 2))
    state.ui = { mode: 'walk' }
    return `你眼前一黑倒了下去……再睁眼时，人已经躺在${this.world.name(home)}，浑身都疼。醒来时生命 ${state.numbers['health(player)']}。`
  }

  /**
   * 世界的钟：24 拍算一天。夜里（20 点到早上 6 点）事实表里就有 night(world)，
   * 数据里可以用 {"gate": {"fact": "night(world)"}} 做“夜里才开”的门。规则能读 hour(world)/day(world)。
   * 天亮天黑各说一句，玩家才感觉得到时间在走。
   */
  clockStep(state) {
    // 开局是早上八点（第 0 拍），24 拍一天，所以第 12 拍入夜、第 22 拍天亮。
    const hour = (state.step + 8) % 24
    state.numbers['hour(world)'] = hour
    state.numbers['day(world)'] = Math.floor((state.step + 8) / 24) + 1
    const wasNight = hasFact(state, 'night(world)')
    const isNight = hour >= 20 || hour < 6
    setFlag(state, 'night', 'world', isNight)
    // 天光变了要说一句，但别像状态栏播报：把它写进眼前的景里（review r2：三票都说「天黑了。」像界面）。
    if (isNight && !wasNight) return '天黑下来了，远处只剩个形状。'
    if (!isNight && wasNight) return '天亮了，石头和路又看得清了。'
    return null
  }

  /** 现在是什么时辰，给界面上显示。 */
  timeWord(state) {
    const hour = number(state, 'hour(world)') % 24
    if (hour < 6) return '深夜'
    if (hour < 8) return '早晨'
    if (hour < 11) return '上午'
    if (hour < 14) return '中午'
    if (hour < 17) return '下午'
    if (hour < 20) return '傍晚'
    return '夜里'
  }

  /**
   * 一句话前面要不要挂名字。
   * 人在说话 → 「小蒂：「…」」；**地方/东西在“开口”**（规则挂在地方上，文本自己写了“他从对岸过来”）
   * 就不能挂成「静湖·东岸：「…」」——那读起来像岸在说话（b1 的老鸦那条就是）。
   */
  speechLine(text, self) {
    if (self && this.world.isCharacter(self)) return `${this.world.name(self)}：「${text}」`
    return String(text)
  }

  takeEffect(state, effect, self, context) {
    const { lines, replies, remember, listeners } = context
    if (effect.kind === 'say') {
      // 走路这一拍不插台词（review r2：赶路时夹进不在场的人的话、上一条规则的残留）。
      // 旁白（narration）留着：「他抬头看了一眼」正是“有人注意到你进来了”。
      if (context.travelling && !effect.narration) return
      // 结构化那句没填出来（比如引用了没有值的 $where），但规则带了口语/旁白：
      // 把看得见的那一句说出来，别让整条反应悄悄消失。
      if (effect.line === null || effect.line === undefined) {
        if (effect.text) lines.push(effect.text)
        return
      }
      const to = effect.to || null
      for (const who of new Set([...listeners, to].filter(Boolean))) {
        if (who === self) continue
        remember(who, { step: state.step, said: effect.line, by: self, to: to ?? PLAYER })
      }
      if (to === null || to === PLAYER) {
        replies.push({ by: self, sentence: effect.line })
        // 规则可以给这句话配一句口语（"text"）。加 "narration": true 就是旁白——
        // 不套“谁：「…」”，因为那句话不是他说的，是给玩家看的描写。
        if (effect.text && effect.narration) lines.push(effect.text)
        else lines.push(effect.text
          ? this.speechLine(effect.text, self)
          : this.render.sentenceText(this.render.readLine(effect.line), self, PLAYER, effect.tense))
      } else {
        if (effect.text && effect.narration) lines.push(effect.text)
        else lines.push(effect.text
          ? this.speechLine(effect.text, self)
          : this.render.sentenceText(this.render.readLine(effect.line), self, to, effect.tense))
        // 说给在场的一个角色听：他可以当场接一句（只接一层）。
        if (!context.depth && this.world.isPerson(to) && context.pending) {
          context.pending.push({ self: to, trigger: { kind: 'heard', by: self, line: effect.line } })
        }
      }
    } else if (effect.kind === 'do') {
      const parsed = this.render.readContent(effect.event)
      if (!parsed || parsed.content.kind !== 'event') return
      const node = parsed.content
      // 参数的值可能是东西（有 id），也可能是特殊词（player、？、unknown，词在 word 里）。
      const arg = key => {
        const value = node.args.find(item => item.key === key)?.value
        if (!value) return undefined
        if (value.kind === 'thing') return value.id
        if (value.kind === 'special') return value.word
        return undefined
      }
      const target = arg('to') ?? arg('on') ?? arg('target') ?? arg('at')
      const picked = arg('thing') ?? arg('with')
      const from = node.name === 'move' ? whereIs(state, self) : undefined
      const outcome = this.executeAction(state, self, node.name, { target, picked })
      for (const event of outcome.events) {
        for (const who of new Set([...listeners, self])) remember(who, { step: state.step, saw: event })
        context.eventsForRules?.push(event)
      }
      // 定时移动只在玩家在出发地或目的地时显示。
      const here = whereIs(state, PLAYER)
      const visible = node.name !== 'move' || from === here || whereIs(state, self) === here
      if (outcome.text && visible && !effect.silent) lines.push(outcome.text)
    } else if (effect.kind === 'now') {
      this.changeFact(state, effect.fact)
    } else if (effect.kind === 'add') {
      this.bumpNumber(state, effect.name, effect.of, effect.by)
    } else if (effect.kind === 'lead') {
      const line = this.pickLead(state, self)
      if (line) {
        const to = effect.to || PLAYER
        replies.push({ by: self, sentence: line })
        lines.push(this.render.sentenceText(this.render.readLine(line), self, to))
        if (to === PLAYER) state.idle = 0
      }
    }
  }

  /** 从主线当前阶段的 leads 里挑一句这个角色还没对玩家说过的。 */
  pickLead(state, self) {
    const stages = this.world.story?.stages ?? []
    const stage = stages.find(item => item.id === state.stage) ?? stages[0]
    const traits = this.world.traits(self)
    const says = (state.saidLeads ??= {})
    const matches = (stage?.leads ?? []).filter(lead => lead.who === self || lead.who === 'trait:person' && traits.includes('person') || (lead.who?.startsWith('trait:') && traits.includes(lead.who.slice(6))))
    const eligible = lead => lead.when === undefined || this.meets(state, lead.when, { actor: self })
    if (!matches.length) return stages.flatMap(item => item.leads ?? []).find(eligible)?.line ?? null
    const candidates = matches.filter(eligible)
    const fresh = candidates.find(lead => !says[`${self}|${lead.line}`])
    const line = (fresh ?? candidates[0])?.line ?? null
    if (fresh) says[`${self}|${line}`] = true
    return line
  }

  /**
   * 玩家说的话要有个像样的接话。规则已经完整复述了这句话里的东西就不再补，
   * 否则补一句澄清式的反问——这样不同的话一定有不同的话回来。
   */
  reflect(state, said, listener, present, replies, remember) {
    if (!listener || !present.includes(listener)) return
    const sentence = this.render.readLine(said.line)
    if (!sentence) return
    const tokens = reflectionTokens(sentence)
    const covered = replies.some(reply => tokens.every(token => reply.sentence.includes(token)))
    if (covered) return
    const template = REFLECTIONS[sentence.type] ?? REFLECTIONS.tell
    const content = sentence.content
    const node = content.kind === 'fact'
      ? `${content.name}(${content.terms.map(this.nodeText).join(', ')})`
      : `${this.nodeText(content.subject)}: ${content.name}(${content.args.map(arg => `${arg.key}=${this.nodeText(arg.value)}`).join(', ')})`
    const line = `{${template}: ${sentence.negated ? 'not ' : ''}${node}}`
    const parsed = this.render.readLine(line)
    if (!parsed) return
    replies.push({ by: listener, sentence: line })
    const memory = state.memory[listener] ?? (state.memory[listener] = [])
    memory.push({ step: state.step, said: line, by: listener, to: PLAYER })
  }

  nodeText(term) {
    if (!term) return '?'
    if (term.kind === 'thing') return term.id
    if (term.kind === 'special') return term.word
    return `$${term.name}`
  }

  // ---------- 主线 ----------

  /** 两句话是不是同一句（表情不算）。读不出来就退回字符串比较。 */
  matchLine(pattern, text) {
    const a = this.render.readLine(String(pattern))
    const b = this.render.readLine(String(text))
    if (a && b) return format({ ...a, emote: null }) === format({ ...b, emote: null })
    return matchesText(pattern, text)
  }

  /**
   * 会走动的人：角色数据里写 "wander": ["loc:a", "loc:b", …]（可选 "wanderEvery": 6），
   * 每这么多拍就换到下一站。完全是按拍数算的，所以能重放。
   * 只在玩家看得见的地方说一句“谁走了 / 谁来了”。
   */
  /**
   * 这一拍谁走开、谁走过来。
   *
   * `engaged` 是**这一拍跟玩家打过交道的人**：你跟他说话、给他东西、他的规则刚对你开过口。
   * 这些人这一拍不走——下一拍可以走。
   * 为什么：不然会出现「他说完邀请，同一拍就走开了」，玩家看得见的那句话接不住。
   * **文案补不了这件事**：能补一句“他说完就走”，补不了“我想应他一声”这个动作。
   */
  wanderStep(state, present, lines, remember, engaged = new Set()) {
    const here = whereIs(state, PLAYER)
    for (const person of this.world.people) {
      if (person.id === PLAYER) continue
      if (engaged.has(person.id)) continue
      const stops = person.wander
      if (!Array.isArray(stops) || stops.length < 2) continue
      const every = Number(person.wanderEvery ?? 6) || 6
      if (state.step % every !== 0) continue
      const destination = stops[Math.floor(state.step / every) % stops.length]
      const from = whereIs(state, person.id)
      if (!from || from === destination || !this.world.things.has(destination)) continue
      setValueFact(state, 'at', person.id, destination)
      const event = `${person.id}: move(to=${destination})`
      const witnesses = new Set([...present, ...this.presentCharacters(state, destination)])
      for (const who of witnesses) if (who !== person.id) remember(who, { step: state.step, saw: event })
      if (from === here) lines.push(`${person.name}走开了。`)
      else if (destination === here) lines.push(`${person.name}走了过来。`)
    }
  }

  /** 这一拍跟玩家打过交道的人：说话的对象、给东西/被作用的人、刚开过口的规则主角。 */
  engagedThisTick(state, { events = [], said = null, listener = null, touched = null, spoke = new Set() } = {}) {
    const engaged = new Set()
    const add = id => {
      const who = typeof id === 'string' ? id.trim() : ''
      if (who && who !== PLAYER && this.world.isCharacter(who)) engaged.add(who)
    }
    if (said) add(listener)
    add(touched)
    for (const event of events) {
      const match = /\bto=([^,)\s]+)/.exec(String(event))
      if (match) add(match[1])
    }
    for (const self of spoke) add(self)
    return engaged
  }

  /** 对话看同一格的对象。遭遇还需要检查挡住相邻出口的敌人。 */
  closeStaleUi(state, lines) {
    const ui = state.ui
    if (!ui?.frames?.length) return
    const root = ui.frames[0]
    const who = root.kind === 'talk' ? root.listener : root.target
    if (!who || !this.world.isCharacter(who)) return
    const here = whereIs(state, PLAYER)
    const target = whereIs(state, who)
    if (root.kind === 'strategies') {
      const exits = exitList(this.world.things.get(here))
      const inReach = target && (target === here || exits.some(exit => exit.to === target))
      if (!inReach || !hasFact(state, `blocking(${who})`)) this.closeMenu(ui)
      return
    }
    if (hasFact(state, `at(${who}, ${here})`)) return
    ui.frames = undefined
    ui.mode = 'walk'
    const said = `${this.world.name(who)}走开了。`
    if (!lines.includes(said)) lines.push(said)
  }

  storyStep(state, { events = [], saidLines = [] } = {}) {
    const stages = this.world.story?.stages ?? []
    const index = stages.findIndex(stage => stage.id === state.stage)
    const stage = stages[index]
    const previousEnding = state.ending
    this.syncEnding(state)
    // 规则要比时间的时候用得上：第几拍、主线走到第几个阶段。
    state.numbers['step(world)'] = state.step
    state.numbers['stage_index(story:main)'] = index < 0 ? 0 : index
    const about = stage?.idle_about ?? stage?.about ?? []
    const touched = [...events, ...saidLines].some(text => about.some(id => text.includes(id)))
    if (touched) state.idle = 0
    else state.idle = (state.idle ?? 0) + 1
    state.numbers['idle(story:main)'] = state.idle

    if (index < 0) return
    if (index + 1 >= stages.length) {
      if (state.ending && state.ending !== previousEnding) return this.arriveLine(stage, state)
      return
    }
    // 玩家可能跳过中间某一段（比如还没听说国王的事就一路走到了王城），
    // 所以从当前阶段往后每一段的 next_when 都看一遍，取满足得最远的那个。
    //
    // 语义：`stages[i].next_when` 是“**离开**第 i 段的条件”，不是“进入第 i+1 段的条件”。
    // 因此**最后一段的 next_when 永远不会被读**（最后一程没有下一段）——想表达“进入结局”，
    // 条件要写在倒数第二段的 next_when 里。a2-lint 会对“最后一段写了 next_when”提提醒。
    const ready = condition => {
      if (condition.fact !== undefined) {
        const text = String(condition.fact).trim()
        const negative = text.startsWith('not ')
        return negative ? !hasFact(state, text.slice(4)) : hasFact(state, text)
      }
      if (condition.saw !== undefined) return events.some(event => this.matchLine(condition.saw, event))
      if (condition.heard !== undefined) return saidLines.some(line => this.matchLine(condition.heard, line))
      return false
    }
    let furthest = index
    for (let i = index; i < stages.length - 1; i++) {
      if ((stages[i].next_when ?? []).some(ready)) furthest = i + 1
    }
    if (furthest === index) return
    // 一拍里可能同时满足好几段的离开条件（玩家一口气走到了很后面）。
    // 状态可以一次跳完，**但每一段的“到了”那句话都要说**——它们是对中间那几个动作的回应，
    // 吞掉就等于玩家做的事没有回音。所以逐段推进、逐段收集，最后按顺序一起给。
    const reached = []
    for (let i = index; i < furthest; i++) {
      const from = stages[i]
      const next = stages[i + 1]
      removeFact(state, `stage(story:main, stage:${from.id})`)
      addFact(state, `stage(story:main, stage:${next.id})`)
      state.stage = next.id
      state.numbers['stage_index(story:main)'] = i + 1
      const line = this.arriveLine(next, state)
      if (line) reached.push(line)
    }
    state.idle = 0
    state.numbers['idle(story:main)'] = 0
    // 每一段的“到了”那句话（story/base.json 里写 arrive_text，可以按结局分开写）。
    return reached.length ? reached.join('\n') : null
  }

  /** 这一段该说的那句“到了”。可以是字符串，也可以按当前结局挑一句。 */
  arriveLine(stage, state) {
    const raw = stage?.arrive_text
    if (raw === undefined || raw === null) return null
    if (stage.arrive_when && !this.meets(state, stage.arrive_when, { actor: PLAYER })) return null
    if (typeof raw === 'string') return raw.trim() || null
    if (typeof raw !== 'object') return null
    const ending = endingOf(state)
    const picked = (ending && raw[ending]) ?? raw.default ?? ''
    return typeof picked === 'string' && picked.trim() ? picked.trim() : null
  }

  // ---------- 外面的几个问题 ----------

  presentCharacters(state, here) {
    return this.world.people
      .filter(person => person.id !== PLAYER && whereIs(state, person.id) === here && this.world.isPerson(person.id))
      .map(person => person.id)
  }

  /** 那个地方有没有挡路的东西（有 foe 性质、blocking 还成立、就在那儿）。 */
  blockerAt(state, location) {
    for (const id of thingsAt(state, location)) {
      if (id === PLAYER) continue
      if (!this.world.hasTrait(id, 'foe')) continue
      if (hasFact(state, `blocking(${id})`)) return id
    }
    return null
  }

  /**
   * 走一步要到哪儿：给的是地方就直接去；给的是一个人（包括 player），就往那个人所在的地方走一步
   * （按最短的路，走不到就停在原地）。
   */
  destinationOf(state, actor, target) {
    const thing = this.world.things.get(target)
    if (thing) {
      if (thing.kind === 'loc') return target
      const at = whereIs(state, target)
      if (!at) return null
      return this.stepToward(state, whereIs(state, actor), at)
    }
    return null
  }

  /** 从 from 到 to 的最短路上的下一格（就是这一步走到的地方）。 */
  stepToward(state, from, to) {
    if (!from || !to) return null
    if (from === to) return from
    const seen = new Set([from])
    const queue = [[from, from]]
    while (queue.length) {
      const [where, firstStep] = queue.shift()
      for (const exit of exitList(this.world.things.get(where))) {
        const next = exit.to
        if (seen.has(next)) continue
        if (!this.exitOf(this.world.things.get(where), exit.direction)) continue
        seen.add(next)
        const step = where === from ? next : firstStep
        if (next === to) return step
        queue.push([next, step])
      }
    }
    return null
  }

  traitsMap() {
    if (!this._traits) {
      this._traits = {}
      for (const [id, thing] of this.world.things) this._traits[id] = thing.traits ?? []
    }
    return this._traits
  }

  rulesList() {
    const byId = new Map()
    const push = (id, problem) => {
      const list = byId.get(id) ?? []
      list.push(problem)
      byId.set(id, list)
    }
    for (const rule of this.rules) {
      const id = rule.id ?? '(没有编号)'
      if (!byId.has(id)) byId.set(id, [])
    }
    for (const [id, problems] of this.compiled.problems) for (const problem of problems) push(id, problem)
    for (const text of this.ruleProblems) {
      const match = /^规则 (.+?)：([\s\S]*)$/.exec(text)
      if (match) push(match[1], match[2])
      else push('(检查)', text)
    }
    return [...byId.entries()].map(([id, problems]) => ({ id, problems }))
  }

  // ---------- 协议 ----------

  handle(request) {
    const op = request?.op
    if (op === 'new') {
      const state = this.newGame(request.seed ?? 1)
      return { state, text: this.openingText(this.get(state)), seed: this.get(state).seed }
    }
    if (op === 'choices') {
      const state = this.get(request.state)
      if (!state) throw new Error(`没有状态 ${request.state}`)
      return this.choicesOf(state)
    }
    if (op === 'choose') {
      const state = this.get(request.state)
      if (!state) throw new Error(`没有状态 ${request.state}`)
      return this.choose(state, request.choice)
    }
    if (op === 'rules') return { rules: this.rulesList() }
    if (op === 'map') return this.mapView()
    throw new Error(`不认识的请求 ${JSON.stringify(request)}`)
  }

  /**
   * 地图：给检查看的那一份（协议见 records/base-checks.md）。
   * - `places`：所有地方，带 `area`（区）。
   * - `ways`：所有路，**眼下不通的也列**（闸门是路上的条件，不是路的缺席）；
   *   靠动作过去的（翻墙、被抬走）算 `how: "action"`，方向词不用东南西北。
   */
  mapView() {
    const places = this.world.places.map(place => ({
      id: place.id,
      name: place.name,
      area: place.area ?? '',
    }))
    const known = new Set(places.map(place => place.id))
    const ways = []
    for (const place of this.world.places) {
      for (const [dir, raw] of Object.entries(place.exits ?? {})) {
        const to = typeof raw === 'string' ? raw : raw?.to
        if (!to || !known.has(to)) continue
        ways.push({ from: place.id, to, dir, how: 'walk' })
      }
    }
    // 靠动作过去的路：先看这个动作挂在哪些地方的性质上，再看它能把人挪到哪儿。
    const whereCanDo = new Map()
    for (const place of this.world.places) {
      for (const trait of place.traits ?? []) {
        for (const entry of this.world.behaviors.traits?.[trait]?.menu ?? []) {
          if (!entry?.does) continue
          const list = whereCanDo.get(entry.does) ?? []
          list.push(place.id)
          whereCanDo.set(entry.does, list)
        }
      }
    }
    for (const [name, action] of Object.entries(this.world.behaviors.actions ?? {})) {
      const froms = whereCanDo.get(name)
      if (!froms?.length) continue
      const targets = new Set()
      for (const plan of Object.values(action?.outcomes ?? {})) {
        for (const change of plan?.changes ?? []) {
          if (typeof change?.move === 'string' && known.has(change.move)) targets.add(change.move)
        }
      }
      for (const from of froms) {
        for (const to of targets) ways.push({ from, to, dir: 'up', how: 'action' })
      }
    }
    // 方向对不上的路：跨区的长路两头都写成了同一个方向（比如两岸之间那条）。
    // 地图上标 `bend`——“这条路不按方位走”——基础检查就不会拿它去比方位和先后。
    const opposite = { north: 'south', south: 'north', east: 'west', west: 'east' }
    const byEdge = new Map(ways.map(way => [`${way.from}|${way.to}`, way]))
    for (const way of ways) {
      if (way.how !== 'walk' || !opposite[way.dir]) continue
      const back = byEdge.get(`${way.to}|${way.from}`)
      if (!back || back.how !== 'walk') continue
      if (back.dir === opposite[way.dir]) continue
      way.bend = true
      back.bend = true
    }
    return {
      start: this.world.data?.start ?? this.world.places[0]?.id,
      places,
      ways,
    }
  }

  builtinTalk(request) {
    return builtinTalk(request)
  }
}

// ---------- 小工具 ----------

const note = text => ({ step: false, text, replies: [] })

/**
 * 两份状态的“这一处”是不是一样：只比**和玩家、和这个东西有关**的事实，加上数字。
 * 别的角色走来走去不在里面——他们动他们的，不该让“你又看了一眼”变成走一拍。
 */
function sameWorld(before, after, target) {
  // 跟玩家或**这一眼的对象**有关的事实变了，世界就变了——不能把这一拍丢掉。
  // 以前只认 `, target)` / `(target,` 两种写法，于是 `hands_told(char:innkeeper)` 这种
  // 单参数事实（正好是“打量了他之后落下的锁”）不算变化，重复观察那一拍被整拍丢弃：
  // `now` 没落、同一条旁白每一眼都重播（a1 报的玛尔特 ×3）。
  const matters = fact => fact.includes('player') || (target && fact.includes(target))
  const pickFacts = state => state.facts.filter(matters)
  const left = pickFacts(before)
  const right = pickFacts(after)
  if (left.length !== right.length) return false
  for (let index = 0; index < left.length; index++) {
    if (left[index] !== right[index]) return false
  }
  // 钟点、天数、拍数、多久没动——这些每一拍都会变，不算“世界变了”。
  const TIME_NUMBER = /^(hour|day|step)\(world\)$|^idle\(/
  const stable = state => Object.fromEntries(Object.entries(state.numbers ?? {}).filter(([key]) => !TIME_NUMBER.test(key)))
  return JSON.stringify(stable(before)) === JSON.stringify(stable(after))
}

const RESULT_TEXT = { success: '成了', partial: '勉强', failure: '没成' }

const REFLECTIONS = { tell: 'ask', ask: 'answer', request: 'refuse', promise: 'ask ponder', thank: 'ask smile' }

function lastFrame(ui) {
  return ui.frames?.at(-1)
}

function reflectionTokens(sentence) {
  const content = sentence.content
  if (content.kind === 'fact') return [...content.terms.map(term => (term.kind === 'thing' ? term.id : term.word)), `${content.name}(`]
  return [...content.args.map(arg => (arg.value.kind === 'thing' ? arg.value.id : arg.value.word)), (content.subject.kind === 'thing' ? content.subject.id : content.subject.word), `${content.name}(`]
}

function matchesText(pattern, text) {
  return String(text).includes(String(pattern))
    || pattern === text
}

const argLabel = key => ({ to: '给谁', thing: '哪一样', on: '对什么', with: '用什么', at: '去哪里', target: '对谁' }[key] ?? key)

const shortMeaning = meaning => {
  const text = String(meaning).replace(/^打量.*$/, '打量').replace(/^拿起来.*$/, '拿起')
  return text.length > 6 ? text.slice(0, 6) : text
}

function interpolate(text, vars, world) {
  return String(text).replace(/\$(\w+)/g, (_, key) => (vars[key] === undefined ? '' : world.name(String(vars[key]))))
}

// 引擎自带的说话模块，a1 的 grammar/talk.mjs 不在时用它。
import { talkChoices as builtinTalk } from './talk_builtin.mjs'

export async function createGame() {
  const { loadAll } = await import('./load.mjs')
  const parts = await loadAll()
  const game = new Game(parts)
  await game.useExternalTalk()
  return game
}


