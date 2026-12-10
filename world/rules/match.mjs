// 规则的参考实现。只用 Node.js 自带的东西。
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
//   node rules/match.mjs --check 某个文件    检查分件、规则数组或含 rules / rules_example 的 JSON 文件
//   node rules/match.mjs --tries            把 base.json 里的几个例子跑一遍，打印每次用了哪条规则、反应是什么

import { parse, parseContent, format, formatContent } from '../grammar/parse.mjs'
import { bindCondition, conditionReads, effectWrite } from '../content/model.mjs'

const isLine = text => text.trimStart().startsWith('{')
const isMemoryPattern = text => isLine(text) || /:\s*[^:()]+\(/.test(text)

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

// 规则里写“谁”的地方（by、to、of）：$变量 换成它的值，别的原样。
function resolve(text, bound) {
  if (!text.startsWith('$')) return text
  const v = bound[text.slice(1)]
  if (v === undefined || v.content !== undefined) throw new Error(`变量 ${text} 没有值`)
  return termText(v)
}

function conditions(rule, start, self, world, grammar) {
  const first = (pattern, texts, bound) => {
    for (const text of texts) {
      const found = match(pattern, read(text, grammar), bound)
      if (found) return found
    }
    return null
  }
  return bindCondition(rule.if, world, start, {
    self, custom: world.customConditions,
    resolve: (value, bound) => substituteFields({ value }, bound).value,
    matchFact: (key, facts, bound) => key.includes('(') || key.startsWith('$')
      ? first(read(key, grammar), [...facts].filter(text => text.includes('(')), bound)
      : [...facts].includes(key) ? bound : null,
    matchMemory(key, entries, bound) {
      if (!isMemoryPattern(key)) return entries.some(entry => entry.saw === key || entry.said === key) ? bound : null
      const pattern = read(key, grammar)
      return first(pattern, [...entries].reverse().map(entry => pattern.kind === 'line' ? entry.said : entry.saw).filter(Boolean), bound)
    },
  })
}

function substituteFields(row, bound) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'string'
    ? value.replace(/\$([\p{L}_][\p{L}\p{N}_]*)/gu, name => resolve(name, bound)) : value]))
}

function reaction(effect, bound, grammar, heard) {
  const to = () => resolve(effect.to ?? (heard ? '$speaker' : ''), bound)
  const changes = effect.changes ? { changes: effect.changes.map(row => reaction(row, bound, grammar, heard)) } : {}
  const text = effect.text === undefined ? {} : { text: effect.text }
  if (effect.say !== undefined) return { say: write(fill(read(effect.say, grammar), bound)), to: to(), ...changes, ...text }
  if (effect.do !== undefined) return { do: write(fill(read(effect.do, grammar), bound)), ...changes, ...text }
  if (effect.now?.includes('(')) return { now: write(fill(read(effect.now, grammar), bound)) }
  if (effect.lead !== undefined) return { lead: effect.lead, to: to(), ...changes, ...text }
  effectWrite(effect)
  return substituteFields(effect, bound)
}

function ruleError(rule, field, cause) {
  const source = rule.file ? rule.file + ' · ' : ''
  return new Error(source + rule.id + ' · ' + field + '：' + cause.message, { cause })
}

/**
 * 一拍里，一个角色碰上一件事，用哪条规则。
 *   trigger: { kind: 'heard', self, by, line } | { kind: 'saw', self, event } | { kind: 'tick', self }
 *   world:   { traits: { 角色: [性质] }, facts: [事实], numbers: { "名字(谁)": 数 }, memory: { 角色: [记录] } }
 * 返回 { id, then }，then 是把变量都填好的反应；没有规则对得上就返回 null。
 * 几条都对得上时：先用 who 写明是这个角色的，再用条件多的，再用写在前面的。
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
    try { bound = conditions(rule, bound, trigger.self, world, grammar) }
    catch (cause) { throw ruleError(rule, 'if', cause) }
    if (!bound) continue
    const score = (own ? 1000 : 0) + (Array.isArray(rule.if) ? rule.if.length : Number(rule.if !== undefined))
    if (!best || score > best.score) best = { rule, bound, score }
  }
  if (!best) return null
  const heard = trigger.kind === 'heard'
  try {
    return { id: best.rule.id, then: best.rule.then.map(effect => reaction(effect, best.bound, grammar, heard)) }
  } catch (cause) { throw ruleError(best.rule, 'then', cause) }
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

    function checkConditions(rows) {
      for (const condition of Array.isArray(rows) ? rows : [rows]) {
        if (condition.and || condition.or || condition.not) {
          const original = new Set(bound)
          const restore = () => { bound.clear(); for (const name of original) bound.add(name) }
          if (condition.and) checkConditions(condition.and)
          else if (condition.or) {
            const branches = condition.or.map(row => {
              restore()
              checkConditions([row])
              return new Set(bound)
            })
            restore()
            for (const name of branches[0] ?? []) if (branches.every(branch => branch.has(name))) bound.add(name)
          } else { checkConditions([condition.not]); restore() }
          continue
        }
      if (condition.fact?.includes('(') || condition.fact?.startsWith('$')) {
        const fact = attempt('fact', () => read(condition.fact, grammar))
        if (!fact) continue
        if (fact.kind !== 'content' || fact.content.kind !== 'fact') { problem('fact 要写一个事实'); continue }
        const used = new Set()
        variablesIn(fact, used)
        if (fact.negated) needs('not 的 fact', used)
        else used.forEach(name => bound.add(name))
      } else if (typeof condition.remembers === 'string' && isMemoryPattern(condition.remembers)) {
        const pattern = attempt('remembers', () => read(condition.remembers, grammar))
        if (condition.by !== undefined) who('by', condition.by)
        if (condition.of !== undefined) who('of', condition.of)
        if (!pattern) continue
        if (pattern.kind === 'content' && pattern.content.kind !== 'event') { problem('remembers 要写一个行为或者一句话'); continue }
        const used = new Set()
        variablesIn(pattern, used)
        used.forEach(name => bound.add(name))
      } else {
        attempt('不认识的条件或条件格式有误', () => conditionReads(condition, id => problem(`函数条件 ${id} 缺少 reads`)))
        for (const value of Object.values(condition)) if (typeof value === 'string')
          needs('条件', [...value.matchAll(/\$([\p{L}_][\p{L}\p{N}_]*)/gu)].map(match => match[1]))
      }
      }
    }
    checkConditions(rule.if ?? [])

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
      } else if (effect.now?.includes('(')) {
        const fact = attempt('now', () => read(effect.now, grammar))
        if (!fact) continue
        if (fact.kind !== 'content' || fact.content.kind !== 'fact') { problem('now 要写一个事实'); continue }
        variablesIn(fact, used)
        needs('now', used)
      } else {
        attempt('不认识的反应或后果格式有误', () => effectWrite(effect))
        for (const value of Object.values(effect)) if (typeof value === 'string')
          needs('后果', [...value.matchAll(/\$([\p{L}_][\p{L}\p{N}_]*)/gu)].map(match => match[1]))
      }
    }
  }
  return problems
}

// ---- 命令行 ----

async function main(argv) {
  const { readFileSync } = await import('node:fs')
  const json = url => JSON.parse(readFileSync(url, 'utf8'))
  const grammar = json(new URL('../grammar/base.json', import.meta.url))
  const behaviors = json(new URL('../behaviors/base.json', import.meta.url))
  const base = json(new URL('./base.json', import.meta.url))

  if (argv[0] === '--check') {
    const file = argv[1]
    const loaded = file ? json(file) : base.rules_example
    let rules = loaded
    if (loaded && typeof loaded === 'object' && !Array.isArray(loaded)) {
      if (Object.hasOwn(loaded, 'rules')) rules = loaded.rules
      else if (Object.hasOwn(loaded, 'rules_example')) rules = loaded.rules_example
      else if (file) {
        const { dirname, relative } = await import('node:path')
        const { fileURLToPath } = await import('node:url')
        const parts = fileURLToPath(new URL('../content/parts/', import.meta.url))
        if (relative(parts, dirname(file)) === '') {
          console.log('此分件没有规则，0 条。')
          return 0
        }
      }
    }
    if (!Array.isArray(rules)) throw new Error('文件里要是规则数组，或者包含数组类型的 rules 或 rules_example。')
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
      world.facts.push(...(example.facts ?? []))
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
