// 规则的执行：一拍里谁按哪条规则反应、反应是什么。
//
// 挑规则的规矩和 rules/match.mjs 的 choose 完全一样（先用写明是这个角色的，再用条件多的，再用写在前面的），
// 只是这里先把规则解析好、把事实解析的结果缓存起来，一拍一拍地跑得快。
//
// 形状（和 rules/base.json 的 world_example 一样）：
//   world = { traits: {谁: [性质]}, facts: ["at(char:x, loc:y)", ...], numbers: {"名字(谁)": 数}, memory: {谁: [{step, saw|said}]} }

import { read, match, fill, write, check as checkShapes } from '../rules/match.mjs'

const OPERATORS = {
  '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  '=': (a, b) => a === b, '!=': (a, b) => a !== b,
}

const termText = term => (term.kind === 'thing' ? term.id : term.kind === 'var' ? `$${term.name}` : term.word)

const factCache = new Map()
function parsedFact(text, grammar) {
  const hit = factCache.get(text)
  if (hit !== undefined) return hit
  let value
  try { value = read(text, grammar) } catch { value = null }
  factCache.set(text, value)
  return value
}

/** 一条规则的 when 写得有多具体：写死的词越多、变量越少，越具体。和 rules/match.mjs 的一致。 */
function specificity(rule) {
  const text = rule.when?.heard ?? rule.when?.saw ?? ''
  if (typeof text !== 'string' || !text) return 0
  let fixed = 0
  let vars = 0
  for (const token of text.match(/\$[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*:[A-Za-z_][A-Za-z0-9_]*|\?/g) ?? []) {
    if (token.startsWith('$')) vars++
    else if (token !== '?') fixed++
  }
  return fixed - vars
}

/** 把一批规则预先读成结构；写错的那条记下问题、跳过去。 */
export function compileRules(rules, grammar) {
  const compiled = []
  const problems = new Map()
  const bySelf = new Map()
  const byTrait = new Map()
  const add = (map, key, entry) => {
    let list = map.get(key)
    if (!list) map.set(key, list = [])
    list.push(entry)
  }
  // `if` 里除了单条事实，还可以写「而且 / 或者 / 不是」：
  // 引擎运行时（`meets`）一直认这三种，编译器以前不认——于是“要么他告诉过你，要么他说了一半”
  // 这种最自然的话写进规则就直接被当成坏规则丢掉。这里让两层认同一套东西。
  const compileCondition = condition => {
    if (condition === null || typeof condition !== 'object') throw new Error(`不认识的条件 ${JSON.stringify(condition)}`)
    if (condition.all !== undefined) return { kind: 'all', conditions: (condition.all ?? []).map(compileCondition) }
    if (condition.any !== undefined) return { kind: 'any', branches: (condition.any ?? []).map(item => [compileCondition(item)]) }
    if (condition.not !== undefined) return { kind: 'not', conditions: [compileCondition(condition.not)] }
    if (condition.fact !== undefined) return { kind: 'fact', pattern: read(condition.fact, grammar) }
    if (condition.remembers !== undefined) return { kind: 'remembers', pattern: read(condition.remembers, grammar), by: condition.by, earlier: condition.earlier === true }
    if (condition.not_remembers !== undefined) return { kind: 'not_remembers', pattern: read(condition.not_remembers, grammar), by: condition.by, earlier: condition.earlier === true }
    if (condition.compare !== undefined) return { kind: 'compare', name: condition.compare, of: condition.of, op: condition.op, to: condition.to }
    throw new Error(`不认识的条件 ${JSON.stringify(condition)}`)
  }
  for (const rule of rules) {
    try {
      const whenKind = rule.when?.heard !== undefined ? 'heard' : rule.when?.saw !== undefined ? 'saw' : rule.when?.tick !== undefined ? 'tick' : null
      if (!whenKind) throw new Error('when 里要写 heard、saw、tick 中的一种')
      const entry = {
        id: rule.id, who: rule.who, whenKind, specificity: specificity(rule),
        heard: whenKind === 'heard' ? read(rule.when.heard, grammar) : null,
        saw: whenKind === 'saw' ? read(rule.when.saw, grammar) : null,
        conditions: (rule.if ?? []).map(compileCondition),
        then: (rule.then ?? []).map(effect => {
          if (effect.say !== undefined) return { kind: 'say', pattern: read(effect.say, grammar), to: effect.to, text: effect.text, narration: effect.narration, tense: effect.tense }
          if (effect.do !== undefined) return { kind: 'do', pattern: read(effect.do, grammar), silent: effect.silent === true }
          if (effect.now !== undefined) return { kind: 'now', pattern: read(effect.now, grammar) }
          if (effect.add !== undefined) return { kind: 'add', name: effect.add, of: effect.of, by: effect.by }
          if (effect.lead !== undefined) return { kind: 'lead', to: effect.to, story: effect.lead }
          throw new Error(`不认识的反应 ${JSON.stringify(effect)}`)
        }),
        order: compiled.length,
      }
      compiled.push(entry)
      // 按“这条规则写给谁”建索引：一个角色只可能是某几个 id、某几个性质，
      // 不必每一拍都从几百条规则里扫一遍。
      if (typeof entry.who === 'string') {
        if (entry.who.startsWith('trait:')) add(byTrait, entry.who.slice(6), entry)
        else add(bySelf, entry.who, entry)
      }
    } catch (error) {
      problems.set(rule.id ?? `第 ${compiled.length + 1} 条`, [error.message])
    }
  }
  compiled.index = { bySelf, byTrait }
  return { rules: compiled, problems }
}

/**
 * 把这一拍的事实按谓词名分组（`at` 一组、`feels` 一组……）。
 * 一条规则的条件只想看某一种事实，不必拿它跟全世界的几百条事实比对。
 */
export function indexFacts(facts, grammar) {
  const index = new Map()
  for (const text of facts ?? []) {
    const parsed = parsedFact(text, grammar)
    if (!parsed || parsed.kind !== 'content') continue
    const name = parsed.content?.name
    if (!name) continue
    let list = index.get(name)
    if (!list) index.set(name, list = [])
    list.push(parsed)
  }
  return index
}

export function checkAll(rules, grammar, behaviors) {
  try {
    return checkShapes(rules, grammar, behaviors)
  } catch (error) {
    return [`规则检查本身出错：${error.message}`]
  }
}

function resolveText(text, bound) {
  if (typeof text !== 'string' || !text.startsWith('$')) return text
  const value = bound[text.slice(1)]
  if (value === undefined || value.content !== undefined) throw new Error(`变量 ${text} 没有值`)
  return termText(value)
}

function holds(conditions, bound, self, world, grammar, factsIndex) {
  let current = bound
  for (const condition of conditions) {
    if (condition.kind === 'fact') {
      const positive = { ...condition.pattern, negated: false }
      const name = condition.pattern?.content?.name
      let found = null
      // 有索引就只看同一种谓词的事实；没有就退回全表扫。
      // 注意：全表里放的是**字符串**，要现场解析；索引里放的已经是解析好的。
      // （这里以前偷懒共用一个循环，不传索引时条件一律不成立——静默少匹配，不报错。）
      const indexed = factsIndex && name ? factsIndex.get(name) ?? [] : null
      if (indexed) {
        for (const parsed of indexed) {
          found = match(positive, parsed, current)
          if (found) break
        }
      } else {
        for (const text of world.facts ?? []) {
          const parsed = parsedFact(text, grammar)
          if (!parsed) continue
          found = match(positive, parsed, current)
          if (found) break
        }
      }
      if (condition.pattern.negated ? found : !found) return null
      if (!condition.pattern.negated) current = found
    } else if (condition.kind === 'remembers' || condition.kind === 'not_remembers') {
      const wanted = condition.kind === 'remembers'
      const by = condition.by === undefined ? undefined : resolveText(condition.by, current)
      let found = null
      const entries = [...(world.memory?.[self] ?? [])].reverse()
      for (const entry of entries) {
        // `earlier: true` 只算这一拍之前的事：“记得他问过一次”不该被“他刚问的这一句”满足。
        if (condition.earlier && Number(entry.step ?? 0) >= Number(world.step ?? 0)) continue
        const text = condition.pattern.kind === 'line' ? entry.said : entry.saw
        if (text === undefined) continue
        if (by !== undefined && entry.by !== by) continue
        const parsed = parsedFact(text, grammar)
        if (!parsed) continue
        found = match(condition.pattern, parsed, current)
        if (found) break
      }
      if (wanted ? !found : found) return null
      if (wanted) current = found
    } else if (condition.kind === 'compare') {
      const who = resolveText(condition.of, current)
      const value = world.numbers?.[`${condition.name}(${who})`] ?? 0
      if (!OPERATORS[condition.op]?.(value, condition.to)) return null
    } else if (condition.kind === 'all') {
      const next = holds(condition.conditions, current, self, world, grammar, factsIndex)
      if (!next) return null
      current = next
    } else if (condition.kind === 'any') {
      let next = null
      for (const branch of condition.branches) {
        next = holds(branch, current, self, world, grammar, factsIndex)
        if (next) break
      }
      if (!next) return null
      current = next
    } else if (condition.kind === 'not') {
      if (holds(condition.conditions, current, self, world, grammar, factsIndex)) return null
    }
  }
  return current
}

function reactions(then, bound, heard, grammar) {
  const out = []
  for (const effect of then) {
    try {
      if (effect.kind === 'say') {
        const to = effect.to ?? (heard ? '$speaker' : undefined)
        // 变量填不出来的时候（比如写了一个没人给值的 $where），别把整条反应丢掉：
        // 只要规则带了 text，就让它以“没有结构化句子”的形式出去，玩家还看得见那句话。
        let line = null
        let target
        try { line = write(fill(effect.pattern, bound)) } catch { line = null }
        try { target = to === undefined ? undefined : resolveText(to, bound) } catch { target = undefined }
        if (line === null && !effect.text) continue
        out.push({ kind: 'say', line, to: target, text: effect.text, narration: effect.narration, tense: effect.tense })
      } else if (effect.kind === 'do') {
        out.push({ kind: 'do', event: write(fill(effect.pattern, bound)), silent: effect.silent })
      } else if (effect.kind === 'now') {
        out.push({ kind: 'now', fact: write(fill(effect.pattern, bound)) })
      } else if (effect.kind === 'add') {
        out.push({ kind: 'add', name: effect.name, of: resolveText(effect.of, bound), by: effect.by })
      } else if (effect.kind === 'lead') {
        const to = effect.to ?? (heard ? '$speaker' : undefined)
        out.push({ kind: 'lead', story: effect.story, to: to === undefined ? undefined : resolveText(to, bound) })
      }
    } catch {
      // 这条反应填不出来（变量没有值之类），跳过它，不拖垮这一拍。
    }
  }
  return out
}

/**
 * 一个角色在这一拍用哪条规则、反应是什么。
 *   trigger = { kind: 'heard', by, line } | { kind: 'saw', event } | { kind: 'tick' }
 * 返回 { id, then: [...] } 或者 null。
 */
export function choose(compiled, self, trigger, world, grammar, factsIndex) {
  const traits = world.traits?.[self] ?? []
  // 只挑“写给我”和“写给我这类人”的规则；顺序仍按文件里的先后，谁先生效不变。
  // 传 `compileRules(...)` 的结果或者它的 `.rules` 都认——少一个“你传错了形状”的坑。
  const index = compiled.index ?? compiled.rules?.index
  let candidates = compiled.rules ?? compiled
  if (index) {
    candidates = [...(index.bySelf.get(self) ?? [])]
    for (const trait of traits) {
      const list = index.byTrait.get(trait)
      if (list) candidates.push(...list)
    }
    if (candidates.length > 1) candidates.sort((a, b) => a.order - b.order)
  }
  let best = null
  for (const rule of candidates) {
    const own = rule.who === self
    if (!own && !traits.some(trait => rule.who === `trait:${trait}`)) continue
    if (rule.whenKind !== trigger.kind) continue
    // 规则的主语可以是人，也可以是一个地方（`who: "loc:lake_altar"`），
    // 所以 category 按 id 的前缀给，别一律当成 char。
    const selfCategory = self.startsWith('loc:') ? 'loc' : self.startsWith('item:') ? 'item' : 'char'
    let bound = { self: { kind: 'thing', category: selfCategory, name: self.replace(/^.*:/, ''), id: self } }
    if (trigger.kind === 'heard') {
      if (!rule.heard) continue
      const speaker = { kind: 'thing', category: 'char', name: trigger.by.replace(/^.*:/, ''), id: trigger.by }
      bound = match(rule.heard, parsedFact(trigger.line, grammar) ?? { kind: 'line' }, { ...bound, speaker })
      if (!bound) continue
    } else if (trigger.kind === 'saw') {
      const parsed = parsedFact(trigger.event, grammar)
      if (!rule.saw || !parsed) continue
      bound = match(rule.saw, parsed, bound)
      if (!bound) continue
    }
    bound = holds(rule.conditions, bound, self, world, grammar, factsIndex)
    if (!bound) continue
    // 分数：自己的 + 具体度（只由 when 算）+ **if 的元素个数**。三件事要记住：
    //   1. 同一个 when 上，`if` 多写一条就是往前挪一位——**它不是“更严”，它是“更前”**；
    //      b7 在谷仓线上踩过：三条“推回话”各多写一条 if，把“不管收场之后该说的那句”饿死了。
    //   2. 想表达“几件事同时成立”又不想抬分，用嵌套的 `{"all": [...]}`：引擎和 `match --check` 都认，
    //      `if` 这里仍然只算一个元素。
    //   3. `when` 里点名一个人/一样东西值 1000，等于 1000 条条件——加条件永远压不过点名（a2-103 记过）。
    const score = (own ? 1000000 : 0) + rule.specificity * 1000 + rule.conditions.length
    if (!best || score > best.score) best = { rule, bound, score }
  }
  if (!best) return null
  return { id: best.rule.id, then: reactions(best.rule.then, best.bound, trigger.kind === 'heard', grammar) }
}

