// 规则的参考实现。只用 Node.js 自带的东西，浏览器里也能直接 import。
//
// 做三件事：
//   check   检查一批规则写得对不对（每句话能不能解析、主语对不对、变量有没有来历、做的事存不存在）
//   match   看一句带变量的写法和一句实际的话（或一件事）对不对得上，对上了变量各是什么
//   choose  发生了一件事，一个角色有几条规则都对得上时，用哪一条，反应是什么
//
// 规则的写法见 base.json 的 rule_shape。世界在这里用的是 base.json 里 world_example 的形状，
// 只为演示；引擎里世界怎么存由你们定，那时把 choose 里查世界的几处换掉就行。
//
// 命令行：
//   node rules/match.mjs --check            检查 base.json 里的示例规则
//   node rules/match.mjs --check 某个文件    检查一个 JSON 文件里的规则（一个数组，或者 { "rules": [...] }）
//   node rules/match.mjs --tries            把 base.json 里的几个例子跑一遍，打印每次用了哪条规则、反应是什么

import { parse, parseContent, format, formatContent } from '../grammar/parse.mjs'

const isLine = text => text.trimStart().startsWith('{')

/** 把规则或记忆里写的一句话、一段内容读成结构。可以带变量。 */
export function read(text, grammar, context = {}) {
  return isLine(text)
    ? { kind: 'line', ...parse(text, grammar, { ...context, variables: true }) }
    : { kind: 'content', ...parseContent(text, grammar, { variables: true }) }
}

/** 把结构写回文字。 */
export const write = value => (value.kind === 'line' ? format(value) : formatContent(value))

const termText = term => (term.kind === 'thing' ? term.id : term.kind === 'var' ? `$${term.name}` : term.word)
const toTerm = (text, grammar) => parseContent(`x(${text})`, grammar, { variables: true }).content.terms[0]

// ---- 对得上吗 ----

function matchTerm(pattern, actual, bound) {
  // `?` 是「任何一个词」。语法层把它读成 special，原来拿 '?' 去跟实际词比相等，
  // 于是 when 里写了 `?` 的规则**一条都不会响**（全库 255 条，条件里 0 条，
  // 所以这只影响"接住哪一句话"，不影响条件求值）。见 a1-322。
  if (pattern.kind === 'special' && pattern.word === '?') return true
  if (pattern.kind !== 'var') return termText(pattern) === termText(actual)
  const had = bound[pattern.name]
  if (had === undefined) { bound[pattern.name] = actual; return true }
  return had.content === undefined && termText(had) === termText(actual)
}

function matchContent(pattern, actual, bound) {
  if (pattern.content.kind === 'var') {
    const whole = { negated: actual.negated, content: actual.content }
    const had = bound[pattern.content.name]
    if (had === undefined) { bound[pattern.content.name] = whole; return true }
    return had.content !== undefined && formatContent(had) === formatContent(whole)
  }
  const p = pattern.content
  const a = actual.content
  if (pattern.negated !== actual.negated || p.kind !== a.kind || p.name !== a.name) return false
  if (p.kind === 'fact') {
    return p.terms.length === a.terms.length && p.terms.every((term, i) => matchTerm(term, a.terms[i], bound))
  }
  if (!matchTerm(p.subject, a.subject, bound)) return false
  // 行为只要求写出来的参数对得上，实际的事多出来的参数不管。
  return p.args.every(arg => {
    const other = a.args.find(candidate => candidate.key === arg.key)
    return other !== undefined && matchTerm(arg.value, other.value, bound)
  })
}

/**
 * pattern 是带变量的写法，actual 是实际的一句话或一件事，都是 read 读出来的结构。
 * bindings 是已经有值的变量。对得上就返回全部变量的值（一份新的），对不上返回 null。
 * 变量的值：词的位置上是一个词；代表整段内容的变量是 { negated, content }。
 */
export function match(pattern, actual, bindings = {}) {
  if (pattern.kind !== actual.kind) return null
  if (pattern.kind === 'line') {
    if (pattern.type !== actual.type) return null
    if (pattern.emote !== null && pattern.emote !== actual.emote) return null
  }
  const bound = { ...bindings }
  return matchContent(pattern, actual, bound) ? bound : null
}

/** 把写法里的变量换成它们的值。有变量没有值就报错。 */
export function fill(pattern, bindings) {
  const value = name => {
    if (bindings[name] === undefined) throw new Error(`变量 $${name} 没有值`)
    return bindings[name]
  }
  const term = t => {
    if (t.kind !== 'var') return t
    const v = value(t.name)
    if (v.content !== undefined) throw new Error(`变量 $${t.name} 代表整段内容，不能放在词的位置上`)
    return v
  }
  if (pattern.content.kind === 'var') {
    const v = value(pattern.content.name)
    if (v.content === undefined) throw new Error(`变量 $${pattern.content.name} 是一个词，不能当作整段内容`)
    return { ...pattern, negated: v.negated, content: v.content }
  }
  const c = pattern.content
  const content = c.kind === 'fact'
    ? { ...c, terms: c.terms.map(term) }
    : { ...c, subject: term(c.subject), args: c.args.map(arg => ({ key: arg.key, value: term(arg.value) })) }
  return { ...pattern, content }
}

// ---- 用哪一条 ----

const OPERATORS = {
  '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  '=': (a, b) => a === b, '!=': (a, b) => a !== b,
}

// 规则里写“谁”的地方（by、to、of）：$变量 换成它的值，别的原样。
function resolve(text, bound) {
  if (!text.startsWith('$')) return text
  const v = bound[text.slice(1)]
  if (v === undefined || v.content !== undefined) throw new Error(`变量 ${text} 没有值`)
  return termText(v)
}

function conditions(rule, start, self, world, grammar) {
  let bound = start
  for (const condition of rule.if ?? []) {
    // any / all / not：引擎的 meets 认这三种，这里也要认（否则 match 会把自己的世界判成坏规则）。
    if (condition.any || condition.all || condition.not) {
      const list = condition.not ? [condition.not] : (condition.any ?? condition.all)
      if (!Array.isArray(list) || !list.length) return null
      if (condition.any) {
        let hit = null
        for (const sub of list) {
          hit = conditions({ if: [sub] }, bound, self, world, grammar)
          if (hit) break
        }
        if (!hit) return null
        bound = hit
      } else if (condition.all) {
        for (const sub of list) {
          bound = conditions({ if: [sub] }, bound, self, world, grammar)
          if (!bound) return null
        }
      } else if (conditions({ if: [condition.not] }, bound, self, world, grammar)) {
        return null
      }
      continue
    }
    if (condition.fact !== undefined) {
      const pattern = read(condition.fact, grammar)
      const positive = { ...pattern, negated: false }
      let found = null
      for (const fact of world.facts ?? []) {
        found = match(positive, read(fact, grammar), bound)
        if (found) break
      }
      if (pattern.negated ? found : !found) return null
      if (!pattern.negated) bound = found
    } else if (condition.remembers !== undefined || condition.not_remembers !== undefined) {
      const wanted = condition.remembers !== undefined
      const pattern = read(wanted ? condition.remembers : condition.not_remembers, grammar)
      const by = condition.by === undefined ? undefined : resolve(condition.by, bound)
      let found = null
      for (const entry of [...(world.memory?.[self] ?? [])].reverse()) {
        const text = pattern.kind === 'line' ? entry.said : entry.saw
        if (text === undefined || (by !== undefined && entry.by !== by)) continue
        found = match(pattern, read(text, grammar), bound)
        if (found) break
      }
      if (wanted ? !found : found) return null
      if (wanted) bound = found
    } else if (condition.compare !== undefined) {
      const value = world.numbers?.[`${condition.compare}(${resolve(condition.of, bound)})`] ?? 0
      if (!OPERATORS[condition.op]?.(value, condition.to)) return null
    } else {
      throw new Error(`规则 ${rule.id}：不认识的条件 ${JSON.stringify(condition)}`)
    }
  }
  return bound
}

function reaction(effect, bound, grammar, heard) {
  const to = () => resolve(effect.to ?? (heard ? '$speaker' : ''), bound)
  if (effect.say !== undefined) return { say: write(fill(read(effect.say, grammar), bound)), to: to() }
  if (effect.do !== undefined) return { do: write(fill(read(effect.do, grammar), bound)) }
  if (effect.now !== undefined) return { now: write(fill(read(effect.now, grammar), bound)) }
  if (effect.add !== undefined) return { add: effect.add, of: resolve(effect.of, bound), by: effect.by }
  if (effect.lead !== undefined) return { lead: effect.lead, to: to() }
  throw new Error(`不认识的反应 ${JSON.stringify(effect)}`)
}

// 规则的模式有多具体：写死的词越多、变量越少，越具体。
// {ask: knows(char:smith, ?)}（写死了人，剩一个 ?）比 {ask: knows($who, $secret)}（两个变量）具体，
// 所以前者先接住。不然“问谁知道”这种泛泛的规则会抢走“问某个具体的人”的规则。
// `?` 是通配（见 matchTerm）：它一个词都不写死，所以**不算具体度**（既不像写死的词那样加分，
// 也不像变量那样扣分）。这样三层顺序才对：写死具体词的 > 写死了人、留一个 `?` 的 > 全是变量的（a1-322）。
function specificity(rule) {
  const text = rule.when?.heard ?? rule.when?.saw ?? ''
  if (typeof text !== 'string' || !text) return 0
  let fixed = 0
  let vars = 0
  const tokens = text.match(/\$[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*:[A-Za-z_][A-Za-z0-9_]*|\?/g) ?? []
  for (const token of tokens) {
    if (token.startsWith('$')) vars++
    else if (token !== '?') fixed++
  }
  return fixed - vars
}

/**
 * 一拍里，一个角色碰上一件事，用哪条规则。
 *   trigger: { kind: 'heard', self, by, line } | { kind: 'saw', self, event } | { kind: 'tick', self }
 *   world:   { traits: { 角色: [性质] }, facts: [事实], numbers: { "名字(谁)": 数 }, memory: { 角色: [记录] } }
 * 返回 { id, then }，then 是把变量都填好的反应；没有规则对得上就返回 null。
 * 几条都对得上时：先用 who 写明是这个角色的，再用模式更具体的（写死的词多），再用条件多的，再用写在前面的。
 */
export function choose(rules, trigger, world, grammar) {
  const traits = world.traits?.[trigger.self] ?? []
  let best = null
  for (const rule of rules) {
    const own = rule.who === trigger.self
    if (!own && !traits.some(trait => rule.who === `trait:${trait}`)) continue
    if (rule.when?.[trigger.kind] === undefined) continue
    let bound = { self: toTerm(trigger.self, grammar) }
    if (trigger.kind === 'heard') {
      bound.speaker = toTerm(trigger.by, grammar)
      bound = match(read(rule.when.heard, grammar), read(trigger.line, grammar), bound)
    } else if (trigger.kind === 'saw') {
      bound = match(read(rule.when.saw, grammar), read(trigger.event, grammar), bound)
    }
    if (!bound) continue
    bound = conditions(rule, bound, trigger.self, world, grammar)
    if (!bound) continue
    const score = (own ? 1_000_000 : 0) + specificity(rule) * 1000 + (rule.if ?? []).length
    if (!best || score > best.score) best = { rule, bound, score }
  }
  if (!best) return null
  const heard = trigger.kind === 'heard'
  return { id: best.rule.id, then: best.rule.then.map(effect => reaction(effect, best.bound, grammar, heard)) }
}

// ---- 写得对吗 ----

function variablesIn(value, into) {
  const term = t => { if (t.kind === 'var') into.add(t.name) }
  const c = value.content
  if (c.kind === 'var') into.add(c.name)
  else if (c.kind === 'fact') c.terms.forEach(term)
  else { term(c.subject); c.args.forEach(arg => term(arg.value)) }
}

/**
 * 检查一批规则，返回发现的问题（一行一个，没有问题就是空的）。
 * behaviors 给了（behaviors/base.json 的内容），就连 do 里做的事存不存在一起查。
 */
export function check(rules, grammar, behaviors) {
  const problems = []
  const known = behaviors && new Set([
    ...Object.keys(behaviors.actions ?? {}),
    ...Object.values(behaviors.encounters_example ?? {}).flatMap(list =>
      Array.isArray(list) ? list.map(strategy => strategy.does ?? strategy.then) : []),
  ])
  const seen = new Set()

  for (const [index, rule] of rules.entries()) {
    const label = `规则 ${rule.id ?? `第 ${index + 1} 条`}`
    const problem = message => problems.push(`${label}：${message}`)
    const attempt = (what, work) => {
      try { return work() } catch (error) { problem(`${what}：${error.message}`); return null }
    }

    if (!rule.id) problem('没有 id')
    else if (seen.has(rule.id)) problem('id 和别的规则重复')
    seen.add(rule.id)
    if (typeof rule.who !== 'string' || !/^[\p{L}_][\p{L}\p{N}_]*:[\p{L}_][\p{L}\p{N}_]*$/u.test(rule.who)) {
      problem('who 要写成一个角色（char:名字）或者一种性质（trait:名字）')
    }

    const bound = new Set(['self'])
    const kinds = ['heard', 'saw', 'tick'].filter(kind => rule.when?.[kind] !== undefined)
    if (kinds.length !== 1) problem('when 里要写 heard、saw、tick 中的一种')
    const heard = kinds[0] === 'heard'
    if (heard) {
      bound.add('speaker')
      const line = attempt('heard', () => read(rule.when.heard, grammar, { speaker: '$speaker', listener: '$self' }))
      if (line && line.kind !== 'line') problem('heard 要写一句话')
      if (line) variablesIn(line, bound)
    } else if (kinds[0] === 'saw') {
      const event = attempt('saw', () => read(rule.when.saw, grammar))
      if (event && (event.kind !== 'content' || event.content.kind !== 'event' || event.negated)) problem('saw 要写一个行为')
      if (event) variablesIn(event, bound)
    }

    const needs = (what, names) => {
      for (const name of names) if (!bound.has(name)) problem(`${what} 用了变量 $${name}，但前面没有出现过`)
    }
    const who = (what, text) => {
      if (typeof text !== 'string') return problem(`${what} 没写是谁`)
      if (text.startsWith('$')) needs(what, [text.slice(1)])
    }

    for (const condition of rule.if ?? []) {
      if (condition.fact !== undefined) {
        const fact = attempt('fact', () => read(condition.fact, grammar))
        if (!fact) continue
        if (fact.kind !== 'content' || fact.content.kind !== 'fact') { problem('fact 要写一个事实'); continue }
        const used = new Set()
        variablesIn(fact, used)
        if (fact.negated) needs('not 的 fact', used)
        else used.forEach(name => bound.add(name))
      } else if (condition.remembers !== undefined || condition.not_remembers !== undefined) {
        const wanted = condition.remembers !== undefined
        const pattern = attempt('remembers', () => read(wanted ? condition.remembers : condition.not_remembers, grammar))
        if (condition.by !== undefined) who('by', condition.by)
        if (!pattern) continue
        if (pattern.kind === 'content' && pattern.content.kind !== 'event') { problem('remembers 要写一个行为或者一句话'); continue }
        const used = new Set()
        variablesIn(pattern, used)
        if (wanted) used.forEach(name => bound.add(name))
        else needs('not_remembers', used)
      } else if (condition.compare !== undefined) {
        who('compare 的 of', condition.of)
        if (!OPERATORS[condition.op]) problem(`compare 的 op 要是 ${Object.keys(OPERATORS).join('、')} 中的一个`)
        if (typeof condition.to !== 'number') problem('compare 的 to 要是一个数')
      } else if (condition.any || condition.all || condition.not) {
        const list = condition.not ? [condition.not] : (condition.any ?? condition.all)
        if (!Array.isArray(list) || !list.length) problem('any/all/not 里要有一组条件')
        else for (const sub of list) if (!sub || typeof sub !== 'object') problem('any/all/not 里的每一项都要是一个条件对象')
      } else {
        problem(`不认识的条件 ${JSON.stringify(condition)}`)
      }
    }

    if (!Array.isArray(rule.then) || rule.then.length === 0) problem('then 里至少要有一个反应')
    for (const effect of rule.then ?? []) {
      const used = new Set()
      if (effect.say !== undefined || effect.lead !== undefined) {
        const to = effect.to ?? (heard ? '$speaker' : undefined)
        who(effect.say !== undefined ? 'say 的 to' : 'lead 的 to', to)
        if (effect.say === undefined) continue
        const line = attempt('say', () => read(effect.say, grammar, { speaker: '$self', listener: to }))
        if (line && line.kind !== 'line') problem('say 要写一句话')
        if (line) variablesIn(line, used)
        needs('say', used)
      } else if (effect.do !== undefined) {
        const event = attempt('do', () => read(effect.do, grammar))
        if (!event) continue
        if (event.kind !== 'content' || event.content.kind !== 'event' || event.negated) { problem('do 要写一个行为'); continue }
        if (termText(event.content.subject) !== '$self') problem('do 的主语必须是 $self')
        if (known && !known.has(event.content.name)) problem(`do 里的 ${event.content.name} 不是 behaviors/ 里有的事`)
        variablesIn(event, used)
        needs('do', used)
      } else if (effect.now !== undefined) {
        const fact = attempt('now', () => read(effect.now, grammar))
        if (!fact) continue
        if (fact.kind !== 'content' || fact.content.kind !== 'fact') { problem('now 要写一个事实'); continue }
        variablesIn(fact, used)
        needs('now', used)
      } else if (effect.add !== undefined) {
        who('add 的 of', effect.of)
        if (typeof effect.by !== 'number') problem('add 的 by 要是一个数')
      } else {
        problem(`不认识的反应 ${JSON.stringify(effect)}`)
      }
    }
  }
  return problems
}

// ---- 命令行 ----

async function main(argv) {
  const { readFileSync, readdirSync } = await import('node:fs')
  const json = url => JSON.parse(readFileSync(url, 'utf8'))
  const grammar = json(new URL('../grammar/base.json', import.meta.url))
  // **把所有 behaviors/*.json 的 actions 合起来**：只读 base.json 时，
  // `world_props.json` 里定义的 `pay_off`、`heave_rubble` 这些会被当成“不存在的事”，
  // 于是 `rules --check` 报假阳（规则明明用的是一个真有的事）。
  const behaviorsBase = json(new URL('../behaviors/base.json', import.meta.url))
  const behaviorsDir = new URL('../behaviors/', import.meta.url)
  const mergedActions = { ...(behaviorsBase.actions ?? {}) }
  for (const name of readdirSync(behaviorsDir).filter(file => file.endsWith('.json'))) {
    try { Object.assign(mergedActions, json(new URL(name, behaviorsDir)).actions ?? {}) } catch { /* 读不了就跳过 */ }
  }
  const behaviors = { ...behaviorsBase, actions: mergedActions }
  const base = json(new URL('./base.json', import.meta.url))

  if (argv[0] === '--check') {
    const loaded = argv[1] ? json(argv[1]) : base.rules_example
    const rules = Array.isArray(loaded) ? loaded : loaded.rules ?? loaded.rules_example
    if (!Array.isArray(rules)) throw new Error('文件里要是一个规则的数组，或者 { "rules": [...] }')
    const problems = check(rules, grammar, behaviors)
    for (const problem of problems) console.log(problem)
    console.log(`${rules.length} 条规则，${problems.length} 个问题。`)
    return problems.length ? 1 : 0
  }

  if (argv[0] === '--tries') {
    let wrong = 0
    for (const example of base.tries_example) {
      const world = structuredClone(base.world_example)
      Object.assign(world.numbers, example.numbers)
      world.memory[example.trigger.self] = [...(world.memory[example.trigger.self] ?? []), ...(example.memory ?? [])]
      const result = choose(base.rules_example, example.trigger, world, grammar)
      const ok = (result?.id ?? null) === example.expect
      if (!ok) wrong++
      console.log(`${ok ? '对' : '不对'}  ${example.about}`)
      console.log(`      用的规则：${result?.id ?? '没有'}${ok ? '' : `（应该是 ${example.expect ?? '没有'}）`}`)
      for (const effect of result?.then ?? []) console.log(`      ${JSON.stringify(effect)}`)
    }
    console.log(`${base.tries_example.length} 个例子，${wrong} 个不对。`)
    return wrong ? 1 : 0
  }

  console.error('用法：node match.mjs --check [文件] | --tries')
  return 2
}

const invoked = typeof process !== 'undefined' && process.argv?.[1]
  ? (await import('node:url')).pathToFileURL(process.argv[1]).href.toLowerCase() === import.meta.url.toLowerCase()
  : false
if (invoked) {
  try {
    process.exitCode = await main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

