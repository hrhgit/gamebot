// 沟通语法的参考解析器。只用 Node.js 自带的东西，浏览器里也能直接 import。
//
// 一句话的形状（和 base.json 的 skeleton 一样）：
//   line  = "{" 句型 [表情] ":" 内容 "}"
//   内容  = ["not"] (事实 | 行为)
//   事实  = 名字 "(" 词 {"," 词} ")"
//   行为  = 词 ":" 名字 "(" [参数 {"," 参数}] ")"
//   参数  = 名字 "=" 词
//   词    = 类别 ":" 名字 | 特殊词
//
// 有哪些句型、每种句型的内容可以是什么、主语必须是谁、能用哪些特殊词、有哪些表情，都从 base.json 读：
// 加句型、加特殊词、加表情只改 base.json；改句子的形状要同时改这个文件。
//
// 规则里的写法（见 rules/）多两样，都要传 { variables: true } 才认：
//   - 词的位置可以写变量 $名字，比如 {request: $self: give(to=$speaker, thing=$thing)}
//   - 整段内容可以是一个变量，比如 {refuse: $what}
// 规则里还会单独写一段内容，不带句型和花括号，用 parseContent 解析：
//   holder(item:oar, $self)        player: take(thing=item:rusty_key)
//
// 命令行：
//   node grammar/parse.mjs "{ask: at(char:smith, ?)}"   解析一句，打印结构和要填的空
//   node grammar/parse.mjs --examples                   检查 base.json 里的全部例句
//   node grammar/parse.mjs --file 某个文件               检查文件里的每一行（一行一句）

const NAME = /[\p{L}_][\p{L}\p{N}_]*/uy
const PUNCTUATION = '{}():,=?'

function tokenize(text) {
  const tokens = []
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (/\s/.test(ch)) { i++; continue }
    if (PUNCTUATION.includes(ch)) { tokens.push({ kind: ch, text: ch, at: i }); i++; continue }
    const variable = ch === '$'
    NAME.lastIndex = variable ? i + 1 : i
    const match = NAME.exec(text)
    if (!match) throw new SyntaxError(`第 ${i + 1} 个字符：不认识的字符“${ch}”`)
    const length = match[0].length + (variable ? 1 : 0)
    tokens.push({ kind: variable ? 'var' : 'name', text: text.slice(i, i + length), at: i })
    i += length
  }
  tokens.push({ kind: 'end', text: '', at: text.length })
  return tokens
}

// 读一串记号的公共部分：词、事实、行为、内容。parse 和 parseContent 都用它。
function reader(text, grammar, options) {
  const specials = new Set(Object.keys(grammar.special_terms ?? {}))
  const tokens = tokenize(text)
  let p = 0
  // 现在按哪种句型的规定来读；单独的一段内容没有句型，什么都可以写。
  const state = { type: '', rule: { content: ['fact', 'event'], special: [...specials] } }

  const peek = (ahead = 0) => tokens[Math.min(p + ahead, tokens.length - 1)]
  const shown = token => (token.kind === 'end' ? '句子结束' : `“${token.text}”`)
  const fail = (token, message) => new SyntaxError(`第 ${token.at + 1} 个字符：${message}`)
  const expect = (kind, what) => {
    const token = peek()
    if (token.kind !== kind) throw fail(token, `这里应该是${what}，看到的是${shown(token)}`)
    p++
    return token
  }
  const name = what => {
    const token = expect('name', what)
    if (token.text === 'not' || specials.has(token.text)) throw fail(token, `“${token.text}”不能用作${what}`)
    return token.text
  }
  const isSpecial = token => (token.kind === 'name' || token.kind === '?') && specials.has(token.text)
  const variable = () => {
    const token = peek()
    if (!options.variables) throw fail(token, `这里不能用变量“${token.text}”（变量只在规则里用）`)
    p++
    return { kind: 'var', name: token.text.slice(1) }
  }

  function term() {
    const token = peek()
    if (token.kind === 'var') return variable()
    if (isSpecial(token)) {
      if (!state.rule.special.includes(token.text)) throw fail(token, `句型 ${state.type} 里不能用“${token.text}”`)
      p++
      return { kind: 'special', word: token.text }
    }
    const category = name('词（类别:名字，或者一个特殊词）')
    expect(':', '“:”（词要写成 类别:名字）')
    const thing = name('名字')
    return { kind: 'thing', category, name: thing, id: `${category}:${thing}` }
  }

  function fact() {
    const start = peek()
    if (!state.rule.content.includes('fact')) throw fail(start, `句型 ${state.type} 的内容不能是事实`)
    const predicate = name('事实的名字')
    expect('(', '“(”')
    const terms = [term()]
    while (peek().kind === ',') { p++; terms.push(term()) }
    expect(')', '“,”或“)”')
    return { kind: 'fact', name: predicate, terms }
  }

  function event() {
    const start = peek()
    if (!state.rule.content.includes('event')) throw fail(start, `句型 ${state.type} 的内容不能是行为`)
    const subjectToken = peek()
    const subject = term()
    const required = state.rule.subject ? options[state.rule.subject] : undefined
    if (required !== undefined && termText(subject) !== required) {
      const who = state.rule.subject === 'speaker' ? '说这句话的人' : '听这句话的人'
      throw fail(subjectToken, `句型 ${state.type} 的主语必须是${who}（${required}）`)
    }
    expect(':', '“:”（行为要写成 谁: 做什么(...)）')
    const predicate = name('行为的名字')
    expect('(', '“(”')
    const args = []
    while (peek().kind !== ')') {
      if (args.length) expect(',', '“,”或“)”')
      const keyToken = peek()
      const key = name('参数的名字')
      if (args.some(arg => arg.key === key)) throw fail(keyToken, `参数“${key}”写了两次`)
      expect('=', '“=”')
      args.push({ key, value: term() })
    }
    expect(')', '“)”')
    return { kind: 'event', subject, name: predicate, args }
  }

  function content() {
    let negated = false
    const notToken = peek()
    if (notToken.kind === 'name' && notToken.text === 'not') { p++; negated = true }
    // 一个变量后面不跟“:”，它代表的是整段内容，不是行为的主语。
    if (peek().kind === 'var' && peek(1).kind !== ':') {
      if (negated) throw fail(notToken, '变量代表整段内容的时候，前面不能加 not')
      return { negated: false, content: variable() }
    }
    const body = peek().kind === 'name' && !isSpecial(peek()) && peek(1).kind === '(' ? fact() : event()
    return { negated, content: body }
  }

  return { state, peek, expect, name, fail, content }
}

/**
 * 把一句话解析成结构；写得不对就抛出 SyntaxError，说明第几个字符、哪里不对。
 *
 * context 可以不给。给了 { speaker, listener }（写成词，比如 'player'、'char:ferryman'），
 * 就检查句型对主语的规定：request 的主语必须是听的人，promise 的主语必须是说的人。
 * 给了 { variables: true }，就按规则里的写法读：可以有变量，不检查空的个数。
 *
 * 结果的样子：
 *   { type: 'ask', emote: null, negated: false,
 *     content: { kind: 'fact', name: 'at', terms: [词, 词] } }
 *   { type: 'tell', emote: 'smile', negated: false,
 *     content: { kind: 'event', subject: 词, name: 'give', args: [{ key: 'to', value: 词 }] } }
 * 词是 { kind: 'thing', category: 'char', name: 'smith', id: 'char:smith' }
 *   或 { kind: 'special', word: '?' }，规则里还可以是 { kind: 'var', name: 'thing' }。
 */
export function parse(line, grammar, context = {}) {
  const types = grammar.sentence_types ?? {}
  const r = reader(line, grammar, context)

  r.expect('{', '“{”')
  const typeToken = r.peek()
  const type = r.name('句型')
  if (!Object.hasOwn(types, type)) {
    throw r.fail(typeToken, `没有“${type}”这种句型，现有的句型是 ${Object.keys(types).join('、')}`)
  }
  r.state.type = type
  r.state.rule = { content: types[type].content ?? ['fact', 'event'], special: types[type].special ?? [], subject: types[type].subject }
  let emote = null
  if (r.peek().kind === 'name') {
    const emoteToken = r.peek()
    emote = r.name('表情')
    const known = grammar.emotes?.list
    if (known && !Object.hasOwn(known, emote)) {
      throw r.fail(emoteToken, `没有“${emote}”这种表情，现有的表情是 ${Object.keys(known).join('、')}`)
    }
  }
  r.expect(':', '“:”')
  const { negated, content } = r.content()
  r.expect('}', '“}”')
  r.expect('end', '句子结束')

  const sentence = { type, emote, negated, content }
  if (!context.variables) {
    const minimum = grammar.slots?.min_slots ?? 0
    const count = slots(sentence).length
    if (count < minimum) throw new SyntaxError(`这一句只有 ${count} 个部分，至少要有 ${minimum} 个`)
  }
  return sentence
}

/**
 * 解析单独的一段内容（一个事实或者一个行为，前面可以有 not），不带句型和花括号。
 * 规则的条件、记忆里记下的事、角色要做的事都是这样写的。结果是 { negated, content }。
 * 这里没有句型，所以特殊词都能用；给了 { variables: true } 才能用变量。
 */
export function parseContent(text, grammar, options = {}) {
  const r = reader(text, grammar, options)
  const result = r.content()
  r.expect('end', '内容结束')
  return result
}

const termText = term => (term.kind === 'thing' ? term.id : term.kind === 'var' ? `$${term.name}` : term.word)

/** 把一段内容写回文字。 */
export function formatContent({ negated, content }) {
  const body = content.kind === 'var'
    ? `$${content.name}`
    : content.kind === 'fact'
      ? `${content.name}(${content.terms.map(termText).join(', ')})`
      : `${termText(content.subject)}: ${content.name}(${content.args.map(arg => `${arg.key}=${termText(arg.value)}`).join(', ')})`
  return `${negated ? 'not ' : ''}${body}`
}

/** 把解析出来的结构写回一句话（写法统一，可以用来比较两句是不是同一句）。 */
export function format(sentence) {
  return `{${sentence.type}${sentence.emote ? ` ${sentence.emote}` : ''}: ${formatContent(sentence)}}`
}

/**
 * 一句话的各个部分，按从左到右的顺序。这是句子的结构，不是玩家要逐个去选的东西。
 * slot 是 type（句型）、emote（表情，带了才有）、predicate（事实或行为的名字）、subject（行为的主语）、
 * term（事实里的第 index 个词）、arg（行为里名叫 key 的参数）。not 不算空。
 */
export function slots(sentence) {
  const { content } = sentence
  const list = [{ slot: 'type', value: sentence.type }]
  if (sentence.emote) list.push({ slot: 'emote', value: sentence.emote })
  if (content.kind === 'var') {
    list.push({ slot: 'content', value: `$${content.name}` })
  } else if (content.kind === 'fact') {
    list.push({ slot: 'predicate', value: content.name })
    content.terms.forEach((term, index) => list.push({ slot: 'term', index, value: termText(term) }))
  } else {
    list.push({ slot: 'subject', value: termText(content.subject) })
    list.push({ slot: 'predicate', value: content.name })
    for (const arg of content.args) list.push({ slot: 'arg', key: arg.key, value: termText(arg.value) })
  }
  return list
}

/** base.json 里的全部例句：[{ type, line, means }]。 */
export function examples(grammar) {
  return Object.entries(grammar.sentence_types ?? {}).flatMap(([type, definition]) =>
    (definition.examples ?? []).map(example => ({ type, ...example })))
}

// ---- 命令行 ----

async function main(argv) {
  const { readFileSync } = await import('node:fs')
  const grammar = JSON.parse(readFileSync(new URL('./base.json', import.meta.url), 'utf8'))

  let lines
  if (argv[0] === '--examples') lines = examples(grammar).map(example => example.line)
  else if (argv[0] === '--file' && argv[1]) lines = readFileSync(argv[1], 'utf8').split(/\r?\n/).filter(line => line.trim())
  else if (argv.length === 1) {
    const sentence = parse(argv[0], grammar)
    console.log(JSON.stringify({ line: format(sentence), slots: slots(sentence), sentence }, null, 2))
    return 0
  } else {
    console.error('用法：node parse.mjs "<一句话>" | --examples | --file <文件>')
    return 2
  }

  let failed = 0
  for (const line of lines) {
    try {
      const sentence = parse(line, grammar)
      console.log(`通过  ${format(sentence)}  （${slots(sentence).length} 个部分）`)
    } catch (error) {
      failed++
      console.log(`不通过  ${line}\n        ${error.message}`)
    }
  }
  console.log(`${lines.length} 句，${failed} 句不通过。`)
  return failed ? 1 : 0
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
