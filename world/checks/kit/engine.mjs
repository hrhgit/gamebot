// 游戏的协议、内部菜单、骰子、状态和数据都通过这一层访问。
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const outcomes = { success: '成功', partial: '勉强', failure: '失败' }
const attributes = { strength: '力气', agility: '手快', wits: '脑子', charm: '嘴' }
const directions = { north: '北', east: '东', south: '南', west: '西', up: '上', down: '下' }
const ordered = values => [...new Set(values)].sort()
const factWords = { at: '位于', holder: '持有关系', blocking: '挡路', knows: '知道', met: '见过',
  been: '到过', night: '入夜', stage: '主线', ending: '结局', rowed_across: '划船过河',
  waded_to_island: '涉水登岛', ferries_free: '免费摆渡', ferryman_saw_you_take_the_boat: '船夫看见你划船' }
const endings = { king_wakes: '国王醒来', new_ruler: '新人掌权', secret_kept: '保住秘密', walked_away: '离开王国' }

export const sameRoll = (a, b) => ['pathIndex', 'actor', 'action', 'target', 'picked', 'occurrence']
  .every(key => a[key] === b[key])

export const actionKind = option => !option?.identity && option?.action === 'open' &&
  option.path?.at(-1)?.id?.startsWith('open:') ? 'open_menu' : option?.action

function declaredMoves(definition, here, target, player) {
  if (!definition) return []
  const resolved = value => ({ $here: here, $target: target, $destination: definition.crossings?.[here] })[value] ?? value
  const plans = [definition, ...Object.values(definition.outcomes ?? {})]
  return ordered([definition.crossings?.[here], ...plans.flatMap(plan => (plan.changes ?? [])
    .flatMap(change => change.set === 'at' && ['$actor', player].includes(change.of) ? [resolved(change.to)] : []))]
    .filter(value => typeof value === 'string' && value.startsWith('loc:') && value !== here))
}

function worldRevision(root) {
  const hash = createHash('sha256')
  function visit(path, prefix) {
    let entries
    try { entries = readdirSync(path, { withFileTypes: true }) } catch (error) {
      if (error.code === 'ENOENT') return
      throw error
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      const name = prefix + entry.name
      const file = join(path, entry.name)
      if (entry.isSymbolicLink()) throw new Error('游戏数据包含目录联接或符号链接，请使用普通的游戏目录')
      if (entry.isDirectory()) visit(file, name + '/')
      if (entry.isFile() && /\.(?:m?js|json)$/.test(name)) hash.update(name).update('\0').update(readFileSync(file)).update('\0')
    }
  }
  for (const rootName of ['engine', 'data', 'behaviors', 'grammar', 'numbers', 'story', 'rules']) {
    visit(join(root, rootName), rootName + '/')
  }
  return hash.digest('hex')
}

export async function openWorld(directory, { testChanges } = {}) {
  const root = realpathSync(directory)
  const revision = worldRevision(root)
  const load = file => import(pathToFileURL(join(root, file)).href)
  const [{ createGame }, model, dice] = await Promise.all([
    load('engine/game.mjs'), load('engine/model.mjs'), load('numbers/dice.mjs'),
  ])
  const game = await createGame()
  if (worldRevision(root) !== revision) throw new Error('加载过程中游戏文件有改动，请等修改完成后重试')
  // 走查测试可以调整这一实例的数据，源文件始终只读。
  if (testChanges) arrangeGame(game, testChanges)
  const { world } = game
  const { PLAYER, number, whereIs, thingsAt, heldBy, heldCount, descOf, holderOf } = model
  const stages = world.story?.stages ?? []
  const name = id => world.word(id)
  const named = id => ({ id, name: name(id) })
  const locations = world.places.map(place => named(place.id))
  const people = world.people.filter(person => person.id !== PLAYER).map(person => named(person.id))
  const locationIds = new Set(locations.map(place => place.id))
  const exits = id => Object.entries(directions).flatMap(([dir, label]) => {
    const exit = game.exitOf(world.things.get(id), dir)
    return exit && locationIds.has(exit.to) ? [{ ...named(exit.to), dir, label, gated: Boolean(exit.gate) }] : []
  })

  // 读取引擎传给效果和事件的分档，并用同一骰子模块核对消耗及分项点数。
  let trace
  let activeCheck
  const execute = game.executeAction.bind(game)
  const applyChanges = game.applyChanges.bind(game)
  const fillEvent = game.fillEvent.bind(game)
  const down = game.checkDown.bind(game)
  const effect = game.takeEffect.bind(game)
  const say = game.doSay.bind(game)
  const advance = game.advance.bind(game)
  const observeOutcome = vars => {
    if (activeCheck && typeof vars?.outcome === 'string' && vars.outcome.startsWith('outcome:')) {
      activeCheck.outcome = vars.outcome.slice('outcome:'.length)
    }
  }
  game.applyChanges = (state, changes, vars) => {
    observeOutcome(vars)
    return applyChanges(state, changes, vars)
  }
  game.fillEvent = (template, vars) => {
    observeOutcome(vars)
    return fillEvent(template, vars)
  }
  const captureArrival = state => {
    if (!trace) return
    const here = whereIs(state, PLAYER)
    trace.locations.add(here)
    for (const id of thingsAt(state, here)) if (id !== PLAYER && world.isCharacter(id)) trace.seen.add(id)
  }
  game.executeAction = (state, actor, action, args = {}) => {
    const natural = state.dice
    const definition = args.strategy ?? world.behaviors.actions?.[action]
    const check = definition?.check
    let input, mark, patch
    if (trace && check) {
      const here = whereIs(state, actor)
      const vars = { actor, target: args.target, picked: args.picked, outcome: null, here,
        targetAt: whereIs(state, args.target), destination: definition.crossings?.[here] }
      input = {
        value: number(state, `${check.attribute}(${actor})`),
        difficulty: game.difficultyOf(state, check.difficulty),
        bonus: (check.bonus ?? []).reduce((total, extra) =>
          total + (game.meets(state, extra.when, vars) ? extra.add : 0), 0),
      }
      const target = args.target ?? null
      const picked = args.picked ?? null
      const occurrence = trace.rolls.filter(roll => roll.actor === actor && roll.action === action &&
        roll.target === target && roll.picked === picked).length
      mark = { actor, action, target, picked, occurrence }
      patch = trace.patches.find(candidate => sameRoll(candidate, mark))
      if (natural !== trace.diceCursor) trace.unverifiedDice = true
      if (patch) state.dice = patch.dice
    }
    const before = state.dice
    const enclosingCheck = activeCheck
    const checkTrace = input ? {} : undefined
    activeCheck = checkTrace
    let result
    try { result = execute(state, actor, action, args) } finally { activeCheck = enclosingCheck }
    captureArrival(state)
    if (trace && actor === PLAYER && !result.blocked) trace.completed = true
    if (trace && actor !== PLAYER && action !== 'move' && result.text && !definition?.narration) trace.unknownVoice = true
    if (trace && input && state.dice !== before) {
      const roller = dice.makeDice(before)
      const roll = dice.check(input, roller, world.numbers)
      const observed = result.roll?.outcome ?? checkTrace.outcome
      const mismatch = roller.state !== state.dice || (observed !== undefined && roll.outcome !== observed)
      trace.unverifiedDice ||= mismatch
      trace.diceCursor = state.dice
      trace.rolls.push({ ...mark, player: actor === PLAYER, ...roll, dice: before,
        after: roller.state, input, forced: Boolean(patch),
        ...(observed === undefined || mismatch ? { inferred: true } : {}) })
    } else if (patch) {
      state.dice = natural
    }
    return result
  }
  game.checkDown = state => {
    captureArrival(state)
    const result = down(state)
    if (trace && result) trace.down = true
    return result
  }
  game.takeEffect = (state, current, self, context) => {
    const count = context.lines.length
    const result = effect(state, current, self, context)
    captureArrival(state)
    const canSpeak = !world.isCharacter(self) || world.isPerson(self)
    if (trace && canSpeak && !current.narration && context.lines.length > count) {
      if (current.kind === 'lead' || (current.kind === 'say' && current.line)) trace.voice = true
      else if (current.kind === 'say') trace.unknownVoice = true
    }
    return result
  }
  game.advance = (state, request) => {
    captureArrival(state)
    const result = advance(state, request)
    if (trace && Array.isArray(result.lines)) {
      trace.turnLines = [...result.lines].filter(Boolean)
      if (request?.said) trace.dialogueLines = trace.turnLines
    }
    return result
  }
  game.doSay = (state, line, listener) => {
    const result = say(state, line, listener)
    if (trace) {
      const sentence = game.render.readLine(line, { speaker: PLAYER, listener })
      const spoken = sentence ? game.render.sentenceText(sentence, PLAYER, listener) : line
      if (trace.dialogueLines && result.text === [spoken, ...trace.dialogueLines].filter(Boolean).join('\n')) {
        trace.spoken = spoken
        trace.reply = trace.dialogueLines.join('\n')
      }
    }
    return result
  }

  const frame = state => state.ui?.frames?.at(-1)
  const stateView = snapshot => {
    const state = snapshot.data
    const location = whereIs(state, PLAYER)
    const inventory = heldBy(state, PLAYER).map(id => ({
      ...named(id), count: heldCount(state, id, PLAYER) || world.things.get(id)?.count || 1,
    })).sort((a, b) => a.id.localeCompare(b.id))
    const stage = stages.find(entry => entry.id === state.stage)
    const here = thingsAt(state, location).filter(id => id !== PLAYER && world.things.has(id))
    const foe = state.ui?.frames?.find(entry => entry.kind === 'strategies')?.target
    return {
      location, place: name(location), description: descOf(state, world.things.get(location)),
      people: here.filter(id => world.isCharacter(id)).map(named),
      items: here.filter(id => !world.isCharacter(id)).map(named),
      exits: exits(location), inventory, health: number(state, 'health(player)'),
      attributes: Object.fromEntries(Object.entries(attributes).map(([key, label]) =>
        [label, number(state, `${key}(player)`)])),
      time: state.step, day: number(state, 'day(world)') || 1, hour: number(state, 'hour(world)'),
      stage: state.stage, stageName: stage?.name ?? stage?.title ?? state.stage,
      // 说话菜单退回自带模块的次数：>0 说明“世界还活着、只是词变少了”，检查要能看见。
      talkFellBack: state.talkFellBack ?? 0,
      memory: state.memory ?? {},
      ending: state.ending ?? state.facts.find(fact => fact.startsWith('ending(story:main, ending:'))
        ?.slice('ending(story:main, ending:'.length, -1) ?? null, facts: state.facts,
      known: ordered([...(state.known ?? []), ...state.facts.filter(fact => /^knows\(player,/.test(fact))]),
      met: ordered([...Object.keys(state.met ?? {}).filter(id => state.met[id]),
        ...state.facts.flatMap(fact => /^met\(([^)]+)\)$/.exec(fact)?.slice(1) ?? [])]),
      visited: ordered([location, ...state.facts.flatMap(fact =>
        /^been\(player, ([^)]+)\)$/.exec(fact)?.slice(1) ?? []),
        ...locations.filter(place => number(state, `visits(${place.id})`) > 0).map(place => place.id)]),
      fainted: snapshot.fainted, encounter: Boolean(foe),
      encounterTarget: foe ? { ...named(foe), blocking: model.hasFact(state, `blocking(${foe})`) } : undefined,
      last: state.last, seed: state.seed,
    }
  }

  const slot = '@bench'
  function withSlot(state, fn) {
    game.states.set(slot, state)
    try { return fn() } finally { game.states.delete(slot) }
  }

  function choices(snapshot) {
    const state = snapshot.data
    const menu = withSlot(state, () => game.handle({ op: 'choices', state: slot }))
    const top = frame(state)
    const location = whereIs(state, PLAYER)
    const wantsEntries = menu.choices.some(choice => /^(m|place):/.test(choice.id))
    const entries = wantsEntries ? game.menuEntries(state, top?.target ?? location) : []
    const strategies = top?.kind === 'strategies' ? game.strategiesFor(state, top.target) : []
    const result = menu.choices.map(choice => {
      const { id, label, kind } = choice
      const colon = id.indexOf(':')
      const type = colon < 0 ? id : id.slice(0, colon)
      const key = colon < 0 ? '' : id.slice(colon + 1)
      const entry = ['m', 'place'].includes(type) ? entries[Number(key)]
        : type === 's' ? strategies[Number(key)] : undefined
      const target = ['open', 'hold'].includes(type) ? key : top?.target ??
        (type === 'move' ? game.exitOf(world.things.get(location), key)?.to
          : type === 'place' ? location : PLAYER)
      const action = entry?.then ?? entry?.does ?? entry?.opens ??
        (type === 'pick' ? top?.then : kind === 'word' ? 'talk' : type === 'open' ? 'open_menu' : type)
      const opens = entry?.opens ?? (entry?.then && type === 's' ? 'pick_held_item' : undefined)
      // 稳定身份与行号、同类选项数量无关，出口身份同时绑定出发地和目的地。
      const identityBase = entry ? JSON.stringify([type, target, action, opens ?? null, entry.id ?? null]) : undefined
      const stable = entry ? identityBase
        : type === 'move' ? JSON.stringify([type, location, key, target])
        : type === 'pick' ? JSON.stringify([type, target, top.then, snapshot.origins?.at(-1) ?? null, key])
        : type === 'take' ? JSON.stringify([type, target, key])
        : type === 'cancel' ? JSON.stringify([type, top?.kind, top?.target, top?.draft ?? []])
        : kind === 'word' ? JSON.stringify(['word', target, top.draft ?? [], id])
        : id
      return {
        id: stable, engineId: id, label, kind, type, action, target, targetName: name(target),
        direction: type === 'move' ? key : undefined,
        actorKind: target !== PLAYER && world.isCharacter(target) ? '人' : undefined, opens,
        picked: ['pick', 'take'].includes(type) ? key : undefined,
        identityBase, event: entry?.event ?? null,
        destinations: (entry || type === 'pick') ? declaredMoves(
          type === 's' ? entry : type === 'pick' && top?.strategy
            ? strategiesForAction(top) : world.behaviors.actions?.[action],
          location, target, PLAYER) : [],
      }
    })
    const groups = Map.groupBy(result.filter(choice => choice.identityBase), choice => choice.identityBase)
    for (const [base, siblings] of groups) {
      if (siblings.length === 1) continue
      const byEvent = Map.groupBy(siblings, choice => JSON.stringify(choice.event))
      for (const [key, matching] of byEvent) {
        for (const choice of matching) choice.id = JSON.stringify([...JSON.parse(base),
          ...(byEvent.size > 1 ? [{ event: JSON.parse(key) }] : []), ...(matching.length > 1 ? [{ label: choice.label }] : [])])
      }
    }
    return { mode: menu.mode, slot: menu.slot?.name, slotIndex: menu.slot?.index, choices: result }
  }

  function strategiesForAction(top) {
    return world.behaviors.encounters?.[top.target]?.find(strategy => (strategy.then ?? strategy.does) === top.then)
  }

  function normalizeFrames(snapshot) {
    const state = snapshot.data
    const frames = state.ui.frames ?? []
    const origins = snapshot.origins ?? []
    snapshot.origins = frames.map((_, index) => origins[index] ?? null)
    const here = whereIs(state, PLAYER)
    const visible = new Set([...thingsAt(state, here), ...heldBy(state, PLAYER), PLAYER])
    for (const [i, entry] of frames.entries()) {
      if (['main', 'holding'].includes(entry.kind) && !visible.has(entry.target)) {
        throw new Error(`目标版本的「${name(entry.target)}」已离开当前场景，请从可打开的菜单重新记录`)
      }
      if (!['pick', 'contents', 'talk'].includes(entry.kind)) continue
      const parent = { ...snapshot, data: { ...state, ui: { mode: 'menu', frames: frames.slice(0, i) } },
        origins: snapshot.origins.slice(0, i) }
      if (!i) throw new Error('快照的子菜单缺少上层，请重新保存现场')
      const candidates = choices(parent).choices.filter(choice => choice.target === entry.target &&
        (entry.kind === 'pick' ? choice.opens === 'pick_held_item' && choice.action === entry.then
            : entry.kind === 'talk' ? choice.opens === 'talk'
              : ['contents', 'list_contents'].includes(choice.opens)))
      const openers = origins[i] ? [matchChoice(candidates, { id: origins[i] }, {})].filter(Boolean) : candidates
      if (openers.length !== 1) throw new Error('目标版本找不到这个子菜单的唯一入口，请从上层菜单对照')
      const opened = choose(parent, openers[0])
      const rebuilt = frame(opened.state.data)
      if (rebuilt?.kind !== entry.kind) {
        throw new Error(`目标版本的「${openers[0].label}」已无法打开该子菜单，请从上层菜单对照`)
      }
      if (entry.kind === 'talk') {
        const draft = []
        for (const word of entry.draft ?? []) {
          if (!game.askTalk(rebuilt.listener, draft, state).choices?.some(choice => choice.id === word)) {
            throw new Error('目标版本的对话已没有快照中选过的词，请从句式重新对照')
          }
          draft.push(word)
        }
        rebuilt.draft = draft
      }
      frames[i] = rebuilt
      snapshot.origins[i] = openers[0].id
    }
  }

  function matchChoice(menu, requested, option, terminal) {
    const exact = menu.filter(choice => choice.id === requested.id)
    if (exact.length === 1) return exact[0]
    let tuple
    if (requested.id.startsWith('[')) {
      try { tuple = JSON.parse(requested.id) } catch { return undefined }
    }
    if (tuple?.[0] === 'pick' && option.identity === 3 && typeof tuple[3] === 'string') {
      const opener = JSON.parse(tuple[3])
      if (opener.length === 6) {
        const migrated = JSON.stringify([tuple[0], tuple[1], tuple[2], JSON.stringify(opener.slice(0, 5)), tuple[4]])
        const found = menu.filter(choice => choice.id === migrated)
        if (found.length === 1) return found[0]
      }
    }
    const modern = option.identity ? option.identity >= 4 : tuple?.length < 6 || typeof tuple?.[5] === 'object' && tuple[5] !== null
    const event = modern ? tuple?.slice(5).find(value => value && Object.hasOwn(value, 'event'))?.event : tuple?.[5]
    const label = modern ? tuple?.slice(5).find(value => value && Object.hasOwn(value, 'label'))?.label : tuple?.[6]
    const matches = menu.filter(choice => {
      if (tuple && choice.identityBase) {
        const base = JSON.parse(choice.identityBase)
        return base.every((value, index) => value === tuple[index] ||
          (index === 4 && value === null && (option.identity ?? 2) < 3))
      }
      if (option.identity) return false
      if (choice.engineId !== requested.id) return false
      if (choice.direction) return terminal && option.target && option.target === choice.target
      if (choice.kind === 'word') return requested.label === choice.label
      return !terminal || !option.target || option.target === choice.target
    })
    const distinguished = matches.filter(choice => (event === undefined || JSON.stringify(choice.event) === JSON.stringify(event)) &&
      (label === undefined || choice.label === label))
    if (matches.length === 1 && label === undefined && (!modern || event === undefined || distinguished.length)) return matches[0]
    if (distinguished.length === 1 && (event !== undefined || label !== undefined)) return distinguished[0]
    const named = (modern && event !== undefined ? distinguished : matches)
      .filter(choice => choice.label === (label ?? requested.label ?? tuple?.[4]))
    return named.length === 1 ? named[0] : undefined
  }

  function restore(value) {
    if (!value || value.format !== 1 || typeof value.fainted !== 'boolean' || !value.data) {
      throw new Error('快照格式不受支持，请使用这套检查工具保存的快照')
    }
    const snapshot = structuredClone(value)
    const state = snapshot.data
    if (!Array.isArray(state.facts) || state.facts.some(fact => typeof fact !== 'string') ||
        !state.numbers || !state.memory || !Number.isInteger(state.step) ||
        !Number.isInteger(state.dice) || state.dice < 0 || state.dice > 0xffffffff ||
        !['walk', 'menu', 'talk'].includes(state.ui?.mode)) {
      throw new Error('快照缺少有效的事实、数值、记忆、菜单或骰子状态，请检查文件')
    }
    if (!locationIds.has(whereIs(state, PLAYER)) ||
        (stages.length && !stages.some(entry => entry.id === state.stage))) {
      throw new Error('快照的玩家位置或主线阶段在目标游戏里不存在')
    }
    const frames = Array.isArray(state.ui.frames) ? state.ui.frames : []
    if ((state.ui.mode !== 'walk' && frames.length === 0) ||
        frames.some(entry => !entry || !world.things.has(entry.target))) {
      throw new Error('快照里的菜单对象在目标游戏里不存在或菜单已损坏')
    }
    normalizeFrames(snapshot)
    choices(snapshot)
    return snapshot
  }

  function start(seed) {
    const result = game.handle({ op: 'new', seed })
    const data = game.states.get(result.state)
    game.states.delete(result.state)
    return { state: { format: 1, data, fainted: false, origins: [] }, text: result.text }
  }

  function choose(snapshot, choice, { patches = [], legacyDice } = {}) {
    const state = legacyDice === undefined ? snapshot.data : { ...snapshot.data, dice: legacyDice }
    const current = { rolls: [], patches, down: false, voice: false, unknownVoice: false, diceCursor: state.dice,
      locations: new Set(), seen: new Set() }
    trace = current
    try {
      captureArrival(state)
      const result = withSlot(state, () => game.handle({ op: 'choose', state: slot, choice: choice.engineId }))
      const data = game.states.get(result.state)
      game.states.delete(result.state)
      if (!data) throw new Error('引擎没有返回新状态，请检查游戏版本')
      captureArrival(data)
      const encounter = data.ui?.frames?.find(entry => entry.kind === 'strategies')
      if (encounter && world.isCharacter(encounter.target)) current.seen.add(encounter.target)
      const greeted = Object.keys(data.met ?? {}).filter(id =>
        data.met[id] && !state.met?.[id] && Boolean(world.things.get(id)?.greeting))
      const oldFrames = state.ui?.frames ?? []
      const sameFrame = (a, b) => a?.kind === b?.kind && a?.target === b?.target && a?.then === b?.then
      const origins = (data.ui?.frames ?? []).map((entry, i) => sameFrame(entry, oldFrames[i])
        ? snapshot.origins?.[i] ?? null : choice.id)
      return {
        state: { format: 1, data, fainted: snapshot.fainted || current.down, origins },
        text: result.text ?? '', advanced: result.step, rolls: current.rolls,
        unverifiedDice: Boolean(current.unverifiedDice || data.dice !== current.diceCursor),
        spoken: current.spoken, reply: current.reply, said: result.said,
        voice: current.voice || greeted.some(world.isPerson), unknownVoice: current.unknownVoice,
        travelLines: choice.direction && !greeted.length ? current.turnLines : undefined,
        completed: Boolean(current.completed || result.said), faintedNow: current.down,
        locations: [...current.locations].filter(id => locationIds.has(id)), seen: [...current.seen],
      }
    } finally { trace = undefined }
  }

  const probability = roll => dice.odds(roll.input, world.numbers)
  function force(roll, want) {
    if (roll.outcome === want) return roll.dice
    for (let seed = 1; seed <= 65536; seed++) {
      if (dice.check(roll.input, dice.makeDice(seed), world.numbers).outcome === want) return seed
    }
    throw new Error(`找不到能掷出「${outcomes[want]}」的骰子状态，请另选结果`)
  }

  function locate(snapshot, id) {
    const seen = new Set()
    let current = id
    while (current && !seen.has(current)) {
      if (locationIds.has(current)) return current
      seen.add(current)
      current = whereIs(snapshot.data, current) ?? holderOf(snapshot.data, current)
    }
    return null
  }

  function itemHolder(snapshot, id) {
    if (world.isCharacter(id) || locationIds.has(id)) return undefined
    const holder = holderOf(snapshot.data, id) ?? whereIs(snapshot.data, id)
    if (!holder || locationIds.has(holder)) return undefined
    return { ...named(holder), person: world.isCharacter(holder) }
  }

  function subject(snapshot, query) {
    const state = snapshot.data
    const top = frame(state)
    const visible = [...thingsAt(state, whereIs(state, PLAYER)), ...heldBy(state, PLAYER),
      ...(top?.target ? [top.target] : [])].filter(id => id !== PLAYER).map(named)
    return namedMatch(visible, query, '眼前或手上的对象')
  }

  // 先在真实菜单上打开对象。已有的遭遇菜单可直接展开，背包中的物品走背包入口。
  function walkMenu(snapshot) {
    const path = []
    let state = snapshot
    while (choices(state).mode !== 'walk') {
      const cancel = choices(state).choices.find(choice => choice.type === 'cancel')
      if (!cancel || path.length >= 20) throw new Error('回不到走路菜单，请手动退出当前交互')
      path.push(cancel)
      state = choose(state, cancel).state
    }
    return { state, path }
  }

  function objectMenu(snapshot, id) {
    if (frame(snapshot.data)?.target === id && ['main', 'strategies'].includes(frame(snapshot.data).kind)) {
      return { state: snapshot, path: [] }
    }
    let { state, path } = walkMenu(snapshot)
    const menu = choices(state).choices
    const opener = menu.find(choice => choice.type === 'open' && choice.target === id)
    if (opener) return { state: choose(state, opener).state, path: [...path, opener] }
    const bag = menu.find(choice => choice.type === 'open' && choice.target === PLAYER)
    if (bag) {
      state = choose(state, bag).state
      const held = choices(state).choices.find(choice => choice.type === 'hold' && choice.target === id)
      if (held) return { state: choose(state, held).state, path: [...path, bag, held] }
    }
    throw new Error('当前打不开这个对象，请先看这一屏')
  }

  function actionPaths(state, path = [], selected = choices(state).choices) {
    return selected.flatMap(choice => {
      if (choice.type === 'cancel' || choice.opens === 'talk') return []
      const next = [...path, choice]
      if (['pick_held_item', 'contents', 'list_contents', 'strategies'].includes(choice.opens)) {
        const opened = choose(state, choice).state
        if ((opened.data.ui?.frames?.length ?? 0) <= (state.data.ui?.frames?.length ?? 0)) return [next]
        const children = actionPaths(opened, next)
        return children.length ? children : [next]
      }
      return [next]
    })
  }

  function travelPaths(state) {
    const walk = walkMenu(state)
    const choicesHere = choices(walk.state).choices
    const paths = choicesHere.filter(choice => choice.destinations.length).map(choice => [...walk.path, choice])
    for (const choice of choicesHere.filter(choice => choice.type === 'open' && choice.target !== PLAYER)) {
      // 只打开确实定义了位移效果的对象。
      const mightMove = game.menuEntries(walk.state.data, choice.target).some(entry =>
        declaredMoves(world.behaviors.actions?.[entry.then ?? entry.does],
          whereIs(walk.state.data, PLAYER), choice.target, PLAYER).length)
      if (mightMove) paths.push(...actionPaths(choose(walk.state, choice).state, [...walk.path, choice])
        .filter(path => path.at(-1).destinations?.length))
    }
    if (stateView(state).encounter) paths.push(...actionPaths(state).filter(path => path.at(-1).destinations?.length))
    return paths
  }

  function exitReady(snapshot, dir) {
    const state = snapshot.data
    const here = whereIs(state, PLAYER)
    const exit = game.exitOf(world.things.get(here), dir)
    return Boolean(exit && (!exit.gate || game.meets(state, exit.gate, { actor: PLAYER, from: here })) &&
      !game.blockerAt(state, exit.to))
  }

  function talkMenu(state, path) {
    const open = choices(state).choices.find(choice => choice.opens === 'talk')
    if (!open) throw new Error('这个对象现在不能说话，请改选能交谈的人')
    const talkState = choose(state, open).state
    const templates = choices(talkState).choices.filter(choice => choice.kind === 'word').flatMap(type => {
      const typed = choose(talkState, type).state
      return choices(typed).choices.filter(choice => choice.kind === 'word').map(template => ({
        title: `${type.label} / ${template.label}`, label: template.label, type: type.label,
        path: [...path, open, type, template], typed, template,
      }))
    })
    return templates
  }

  function talkFillings(entry, limit = 40) {
    const listener = entry.template.target
    const state = entry.typed.data
    const templateDraft = [...frame(state).draft, entry.template.engineId]
    const view = game.viewOf(state, listener)
    const query = draft => {
      const request = { grammar: world.grammar, view, listener, draft }
      try { if (game.talkModule) return game.talkModule(request) } catch { /* 与引擎使用同一个回退路径 */ }
      return game.builtinTalk(request)
    }
    const path = []
    const fillings = []
    const visit = (draft, menu) => {
      if (menu.done) { fillings.push([...entry.path, ...path]); return }
      if (path.length >= 12) throw new Error('句式的空位过多，请检查游戏的对话配置')
      for (const word of menu.choices) {
        const next = [...draft, word.id]
        path.push(wordChoice(listener, draft, word))
        visit(next, query(next))
        path.pop()
      }
    }
    visit(templateDraft, query(templateDraft))
    const total = fillings.length
    const count = Math.min(limit, total)
    const paths = Array.from({ length: count }, (_, i) => fillings[count === 1 ? 0 : Math.round(i * (total - 1) / (count - 1))])
    return { total, paths }
  }

  function wordChoice(listener, draft, word) {
    return { id: JSON.stringify(['word', listener, draft, word.id]), engineId: word.id,
      label: word.label, type: 'word', kind: 'word', action: 'talk',
      target: listener, targetName: name(listener), actorKind: '人' }
  }

  function searchSpeech(state, path, patterns) {
    const entries = talkMenu(state, path)
    const found = []
    for (const original of patterns) {
      let picked
      for (const entry of entries) {
        if (picked) break
        const snapshot = entry.typed.data
        const listener = entry.template.target
        const pattern = original.replaceAll('$self', listener).replace(/\$(?:who|speaker)\b/g, PLAYER)
        const type = /^\{([^ :]+)/.exec(pattern)?.[1]
        if (frame(snapshot).draft[0] !== `t:${type}`) continue
        const tokens = new Set(pattern.match(/[\w-]+:[\w-]+|\bplayer\b/g) ?? [])
        const find = (draft, words) => {
          const query = game.askTalk(listener, draft, snapshot)
          if (query.done) return game.matchLine(pattern, query.said) ? [...entry.path, ...words] : undefined
          if (words.length >= 8) return undefined
          for (const word of query.choices) {
            if (!tokens.has(word.id.replace(/^w\d+:/, '')) && !word.id.endsWith(':?')) continue
            const result = find([...draft, word.id], [...words, wordChoice(listener, draft, word)])
            if (result) return result
          }
          return undefined
        }
        picked = find([...frame(snapshot).draft, entry.template.engineId], [])
      }
      if (picked) found.push(picked)
    }
    return found
  }

  const stageName = id => world.stageName(id) === id && /^[a-z_-]+$/i.test(id) ? '自定义阶段' : world.stageName(id)
  const endingName = id => endings[id?.replace(/^ending:/, '')] ?? (id ? '已出现结局' : '无')
  const knownFactId = id => world.things.has(id) || Object.hasOwn(world.data?.names ?? {}, id) || id === 'story:main' ||
    stages.some(stage => id === `stage:${stage.id}`) || (id.startsWith('ending:') && Object.hasOwn(endings, id.slice(7)))
  const factText = fact => {
    const rendered = game.render.factText?.(fact)
    // 未登记的名词可能被渲染成同一个占位词，保留原事实才能分辨。
    if ([...fact.matchAll(/\b[a-z_][\w-]*:[\w-]+/g)].some(([id]) => !knownFactId(id))) return fact
    if (rendered && rendered !== fact) return rendered
    const match = /^([\w-]+)\((.*)\)$/.exec(fact)
    if (!match) return fact
    const args = match[2].split(/,\s*/).map(id => {
      if (id === 'world') return '世界'
      if (id === 'story:main') return '主线'
      if (id.startsWith('stage:')) return stageName(id.slice(6))
      if (id.startsWith('ending:')) return endingName(id)
      const word = name(id)
      return word ?? id
    })
    return `${factWords[match[1]] ?? match[1]}（${args.join('、')}）`
  }
  const availableGoal = (goal, view) => (goal.needs ?? []).every(fact =>
    !fact.startsWith('not ') || !view.facts.includes(fact.slice(4)))
  const unmetNeeds = (goal, view) => (goal.needs ?? [])
    .filter(fact => !fact.startsWith('not ') && !view.facts.includes(fact)).length
  const searchKey = snapshot => stateProof(snapshot, 'search')
  return {
    root, revision, start, restore, choices, matchChoice, choose, view: stateView, probability, force, locations, people,
    exits, exitReady, locate, itemHolder, subject, objectMenu, actionPaths, travelPaths, talkMenu, talkFillings, searchSpeech, walkMenu, name, factText,
    targets: [...people, ...world.items.map(item => named(item.id))],
    story: stages.map(stage => ({ id: stage.id, name: stageName(stage.id), about: stage.about ?? [], next: stage.next_when ?? [] })),
    searchGoals: stage => storyGoals(stage, game.rules, world),
    availableGoal, unmetNeeds, searchKey, stageName, endingName,
    proof: (state, { legacy = false } = {}) => stateProof(state, legacy ? 'legacy' : 'position'),
    actorName: name,
  }
}

function stateProof(snapshot, purpose) {
  const data = { ...snapshot.data }
  if (purpose === 'search') delete data.last
  const position = { data, fainted: snapshot.fainted }
  if (purpose === 'position') position.origins = snapshot.origins ?? []
  const hash = createHash('sha256').update(JSON.stringify(position)).digest('hex')
  return purpose === 'position' ? `v2:${hash}` : hash
}

// 测试用，作者不要依赖。用真实引擎构造回归场景。
function arrangeGame(game, changes) {
  if (changes.reverseStrategies) game.world.behaviors.encounters[changes.reverseStrategies].reverse()
  if (changes.duplicateStrategy) {
    const { target, label, newLabel } = changes.duplicateStrategy
    const list = game.world.behaviors.encounters[target]
    const original = list.find(strategy => strategy.label === label)
    list.unshift({ ...original, label: newLabel, check: undefined, outcomes: undefined,
      changes: [], text: '插入项的独立反馈。' })
  }
  if (changes.removeStrategy) {
    const { target, label, replace } = changes.removeStrategy
    const list = game.world.behaviors.encounters[target]
    const at = list.findIndex(strategy => strategy.label === label)
    if (at >= 0) {
      if (replace) list[at] = { ...list[at], label: replace, does: 'test_replacement' }
      else list.splice(at, 1)
    }
  }
  if (changes.redirect) {
    const { from, dir, to } = changes.redirect
    game.world.things.get(from).exits[dir] = to
  }
  if (changes.checkBeforeLook || changes.npcCheckOnAdvance) {
    const look = game.world.behaviors.actions.look
    const checked = { ...look, check: { attribute: 'wits', difficulty: 8 },
      outcomes: Object.fromEntries(Object.keys(outcomes).map(kind => [kind, { text: '试验判定。' }])) }
    game.world.behaviors.actions.look = checked
  }
  if (changes.checkBeforeLook) {
    const open = game.openMenu.bind(game)
    game.openMenu = (state, target) => {
      const result = open(state, target)
      if (target !== 'char:child_ti') return result
      const roll = game.executeAction(state, target, 'look', { target: 'player' })
      return { ...result, text: result.text + '\n' + roll.text }
    }
  }
  if (changes.npcCheckOnAdvance) {
    const advance = game.advance.bind(game)
    game.advance = (state, request) => {
      const result = advance(state, request)
      const roll = game.executeAction(state, 'char:child_ti', 'look', { target: 'player' })
      result.lines.push(roll.text)
      return result
    }
  }
  if (changes.placeAndFaint) {
    const look = game.world.behaviors.actions.look
    game.world.behaviors.actions.look = { ...look, free: false, changes: [
      { set: 'at', of: '$actor', to: changes.placeAndFaint },
      { add: 'health', of: '$actor', by: -100 },
    ] }
  }
  if (changes.narration || changes.unmarkedSpeech) {
    const advance = game.advance.bind(game)
    game.advance = (state, request) => {
      const result = advance(state, request)
      game.takeEffect(state, { kind: 'say', text: changes.narration ?? changes.unmarkedSpeech,
        narration: Boolean(changes.narration), line: changes.narration ? '{tell: asleep(char:king)}' : null }, 'char:child_ti', {
        lines: result.lines, replies: [], listeners: [], remember() {}, depth: 1,
      })
      return result
    }
  }
}

export function namedMatch(values, query, scope) {
  const unique = [...new Map(values.map(value => [value.id, value])).values()]
  const exact = unique.filter(value => value.name === query || value.id === query)
  const found = exact.length ? exact : unique.filter(value => value.name?.includes(query))
  if (found.length === 1) return found[0]
  if (found.length > 1) throw new Error(`「${query}」对应多个对象（${found.map(value => value.name).join('、')}），请用全名`)
  throw new Error(`在${scope}找不到「${query}」，请核对名称`)
}

function storyGoals(stage, rules, world) {
  const goals = []
  const enter = fact => /^(?:been|at)\(player,\s*(loc:[^)]+)\)$/.exec(fact ?? '')?.[1]
  const actionOf = line => /:\s*([\w-]+)\(/.exec(line ?? '')?.[1]
  const ids = line => line?.match(/(?:loc|item|char):[\w-]+/g) ?? []
  const close = stage.next.flatMap(condition => condition.fact ? [condition.fact] : [])
  for (const condition of stage.next) {
    const location = enter(condition.fact)
    if (location) goals.push({ target: location })
    if (condition.saw) {
      for (const target of ids(condition.saw)) goals.push({ target, action: actionOf(condition.saw) })
    }
    if (condition.heard) {
      for (const rule of rules) {
        const compact = text => String(text ?? '').replace(/\s/g, '')
        if (typeof rule.who !== 'string' || !world.things.has(rule.who) ||
            !rule.then?.some(effect => compact(effect.say) === compact(condition.heard))) continue
        goals.push({ target: rule.who, speech: rule.when?.heard, action: actionOf(rule.when?.saw) })
      }
    }
  }
  for (const rule of rules) {
    if (!rule.then?.some(effect => close.includes(effect.now))) continue
    const needs = (rule.if ?? []).flatMap(condition => condition.fact ? [condition.fact] : [])
    const location = needs.map(enter).find(Boolean)
    const target = location ?? (world.things.has(rule.who) ? rule.who : ids(rule.when?.saw)[0])
    if (!target) continue
    const action = actionOf(rule.when?.saw)
    const item = /\b(?:thing|with)=(item:[\w-]+)/.exec(rule.when?.saw ?? '')?.[1]
    goals.push({ target, action, item, speech: rule.when?.heard, needs })
  }
  return goals.length ? goals : stage.about.map(target => ({ target }))
}
