// 把结构变成中文：地方、东西、事实、一件事、一句话。
// 玩家看的每一句文字都从这里出来。腔调由数据和这里的模板决定，不调用任何模型。
//
// 一句话里的词按说话人变人称：等于说话人的说“我”，等于听的人说“你”，别的是名字。
// 所以格里姆回话是「格里姆（叹气）告诉你：「我想要铜币。」」，而不是“格里姆想要铜币”。

import { parse, parseContent } from '../grammar/parse.mjs'

const DIRECTIONS = { north: '北', east: '东', south: '南', west: '西', up: '上', down: '下' }

const DEFAULT_MEANINGS = {
  tell: '告诉', ask: '问', answer: '回答', request: '请', agree: '答应', refuse: '不答应',
  promise: '许诺', thank: '道谢', greet: '打招呼', farewell: '告辞', offer: '提议', apologize: '道歉',
  praise: '夸', insult: '骂', threaten: '威胁', bargain: '还价', lie: '撒谎', gossip: '打听',
}

export function makeRenderer(world) {
  const { grammar } = world
  /** 一个 id 的中文。世界里没有的东西不要退回英文（“shed door”“nobody”），按前缀给个中文说法。 */
  const plainName = id => {
    const text = world.name(id)
    if (world.things?.has(id)) return text
    if (!/^[a-z_]+:[a-z0-9_]+$/.test(String(id))) return text
    // 名字表里专门给过名字（比如“王城”不是地图上的一格）：用名字表里的，别退回“那个地方”。
    if (world.data?.names?.[id] !== undefined) return text
    const prefix = String(id).split(':')[0]
    return { char: '那个人', loc: '那个地方', item: '那样东西' }[prefix] ?? text
  }
  const name = id => plainName(id)
  /**
   * 一个词的中文。世界里没有这个 id（改名没跟上、或者写错了）时**不要退回英文占位**——
   * 玩家会看到“shed door”这种串。按前缀给一个中文说法，至少句子还读得通。
   */
  const word = id => {
    const text = world.word(id)
    if (world.things?.has(id)) return text
    if (!/^[a-z_]+:[a-z0-9_]+$/.test(String(id))) return text
    if (world.data?.names?.[id] !== undefined) return text
    const prefix = String(id).split(':')[0]
    const fallback = { char: '那个人', loc: '那个地方', item: '那样东西', role: '干什么的', mood: '那种心情', secret: '那件事', story: '那件事', ending: '那个了断' }[prefix]
    if (fallback) return fallback
    return /[A-Za-z]/.test(String(text)) ? '那样东西' : text
  }

  /**
   * 一个词在“谁对谁说”的语境里怎么说。ctx = { speaker, listener }，都是 id。
   * where = { predicate, index }：问句里的 ? 按它问的是哪一样来措辞（“在哪”“是谁”“什么”）。
   */
  const termName = (term, ctx = {}, where = {}) => {
    if (!term) return '？'
    if (term.kind === 'thing') {
      if (ctx.speaker !== undefined && term.id === ctx.speaker) return '我'
      if (ctx.listener !== undefined && term.id === ctx.listener) return '你'
      return name(term.id)
    }
    if (term.kind === 'special') {
      if (term.word === 'player') return ctx.speaker === 'player' ? '我' : '你'
      if (term.word === '?') return questionWord(where)
      if (term.word === 'unknown') return '不知道'
      return '你'
    }
    if (term.kind === 'var') return `$${term.name}`
    return String(term)
  }

  /** 问句里的 ? 换成合适的中文：谁、什么、哪、谁知道。 */
  const QUESTION_WORDS = {
    'at:0': '谁', 'at:1': '哪',
    'holder:0': '什么', 'holder:1': '谁',
    'is:0': '谁', 'is:1': '做什么的',
    'wants:0': '谁', 'wants:1': '什么',
    'feels:0': '谁', 'feels:1': '怎么样',
    'fears:0': '谁', 'fears:1': '什么',
    'heading:0': '谁', 'heading:1': '哪',
    'likes:0': '谁', 'likes:1': '谁',
    'knows:0': '谁', 'knows:1': '什么',
    'blocking:0': '谁', 'locked:0': '什么', 'open:0': '什么', 'asleep:0': '谁',
  }
  const questionWord = where => QUESTION_WORDS[`${where.predicate}:${where.index}`]
    ?? (where.index === 0 ? '谁' : '什么')

  const factBody = (node, negated, ctx = {}) => {
    if (node.terms?.some(term => term.kind === 'special' && term.word === 'unknown')) {
      const terms = node.terms.map(term => term.kind === 'special' && term.word === 'unknown' ? { ...term, word: '?' } : term)
      return `不知道${factBody({ ...node, terms }, false, ctx)}`
    }
    const terms = (node.terms ?? []).map((term, index) => termName(term, ctx, { predicate: node.name, index }))
    const [a, b] = terms
    switch (node.name) {
      case 'at': return negated ? `${a}不在${b}` : `${a}在${b}`
      case 'holder': return negated ? `${a}不在${b}手上` : `${a}在${b}手上`
      case 'open': return negated ? `${a}没开着` : `${a}开着`
      case 'locked': return negated ? `${a}没锁` : `${a}锁着`
      case 'blocking': return negated ? `${a}没挡着路` : `${a}挡着路`
      case 'dozing': return negated ? `${a}没在打盹` : `${a}在打盹`
      case 'asleep': return negated ? `${a}醒着` : `${a}睡着不醒`
      case 'is': return negated ? `${a}不是${word(b)}` : `${a}是${word(b)}`
      case 'wants': return negated ? `${a}不想要${b}` : `${a}想要${b}`
      // “往哪儿去”不是“想要什么”：同一件事在句子里的说法不一样。
      case 'heading': return negated ? `${a}不往${b}去` : `${a}往${b}去`
      case 'feels': {
        if (node.terms?.[1]?.word === '?') return `${a}心情怎么样`
        // 心情词有的是形容词（“觉得害怕”），有的是动词短语（“提防着”“在等坏事”）：
        // 后者直接接在人后面读着才对（“王后提防着”），不硬套“觉得”。
        const mood = word(b)
        const term = node.terms?.[1]
        const use = term?.kind === 'thing' && world.wordUse ? world.wordUse(term.id) : (/[着了把在]/.test(mood) ? 'verb' : 'adjective')
        if (use === 'verb') return negated ? `${a}没${mood}` : `${a}${mood}`
        return negated ? `${a}不觉得${mood}` : `${a}觉得${mood}`
      }
      case 'likes': return negated ? `${a}不喜欢${b}` : `${a}喜欢${b}`
      // 怕的是“一件会发生的事”（dread:xxx），不是心情，所以不用“觉得”。
      case 'fears': return negated ? `${a}不怕${b}` : `${a}怕${b}`
      case 'knows': return negated ? `${a}不知道${word(b)}` : `${a}知道${word(b)}`
      case 'key': return negated ? `${a}不是${b}的钥匙` : `${a}是${b}的钥匙`
      case 'stage': return `${word(b)}的时候`
      case 'ending': return `结局：${word(b)}`
      default: {
        const call = `${node.name}(${terms.join(', ')})`
        return negated ? `并不是${call}` : call
      }
    }
  }

  const argOf = (node, key, ctx) => {
    const arg = (node.args ?? []).find(item => item.key === key)
    return arg ? termName(arg.value, ctx, { predicate: node.name }) : '？'
  }

  /**
   * 一件事说成一句话。mood 决定动词的词形：
   *   plain（已经发生）  我把铜币给了你
   *   future（许诺、答应） 我会把铜币给你
   *   imperative（请求）   你把铜币给我
   */
  const eventBody = (node, negated, ctx = {}, mood = 'plain') => {
    const s = termName(node.subject, ctx, { predicate: node.name, index: 0 })
    const verb = (past, will, now) => {
      if (mood === 'refuse') return `${s}不会${String(will).replace(/^会/, '')}`
      // 威胁说的是“我接下来要做什么”，不是“我做过了”：加一个“就”，读着是当场撂话。
      // （“我就和你动手”“我就拿走这支船桨”“我就撞开这扇门”）
      if (mood === 'intent') return `${s}就${String(will).replace(/^会/, '')}`
      if (mood === 'future') return `${s}${will}`
      if (mood === 'imperative') return `${s}${now}`
      return `${s}${past}`
    }
    const body = (() => {
      const thing = argOf(node, 'thing', ctx)
      const to = argOf(node, 'to', ctx)
      switch (node.name) {
        // 还价是“拿东西换”：`我把铜币给了你` 是已经给了，不是要换。
        case 'give': {
          if (mood === 'trade') return `${s}拿${thing}跟${to}换`
          return verb(`把${thing}给了${to}`, `会把${thing}给${to}`, `把${thing}给${to}`)
        }
        case 'take': return verb(`拿起了${thing}`, `拿走${thing}`, `拿起${thing}`)
        case 'drop': return verb(`放下了${thing}`, `会放下${thing}`, `放下${thing}`)
        // 许诺/答应里说“我会打量你”像选错了动作（b7 的试玩 39：玩家连试两次就放弃了那条真路）。
    // 未来形和请求形都换成“去看看”：许诺“我会去看看排班表”、请求“你去看看排班表”，
    // 叙述已经发生的事仍然是“打量了……”（mood 只在这三处用，改不到别的地方）。
    // **不要写“替你”**：那句被人复述时主语会从“我”翻成“你”，写死的代词不跟着翻，
    // 就成了「阿德里安问你：你会替你去看看排班表？」（a1 报的）。能不写代词就不写。
    case 'look': return verb(`打量了${argOf(node, 'on', ctx)}`, `会去看一眼${argOf(node, 'on', ctx)}`, `去看一眼${argOf(node, 'on', ctx)}`)
        case 'open': return verb(`打开了${argOf(node, 'on', ctx)}`, `会打开${argOf(node, 'on', ctx)}`, `打开${argOf(node, 'on', ctx)}`)
        case 'close': return verb(`关上了${argOf(node, 'on', ctx)}`, `会关上${argOf(node, 'on', ctx)}`, `关上${argOf(node, 'on', ctx)}`)
        case 'unlock': return verb(`用${argOf(node, 'with', ctx)}开了${argOf(node, 'on', ctx)}的锁`, `用${argOf(node, 'with', ctx)}开${argOf(node, 'on', ctx)}的锁`, `用${argOf(node, 'with', ctx)}开${argOf(node, 'on', ctx)}的锁`)
        case 'force': return verb(`撞开了${argOf(node, 'on', ctx)}`, `撞开${argOf(node, 'on', ctx)}`, `撞开${argOf(node, 'on', ctx)}`)
        case 'fight': return verb(`和${argOf(node, 'on', ctx)}动了手`, `和${argOf(node, 'on', ctx)}动手`, `和${argOf(node, 'on', ctx)}动手`)
        case 'scare_off': return verb(`用${argOf(node, 'with', ctx)}吓退了${argOf(node, 'on', ctx)}`, `用${argOf(node, 'with', ctx)}吓退${argOf(node, 'on', ctx)}`, `用${argOf(node, 'with', ctx)}吓退${argOf(node, 'on', ctx)}`)
        case 'lure_away': return verb(`用${argOf(node, 'with', ctx)}引开了${argOf(node, 'on', ctx)}`, `用${argOf(node, 'with', ctx)}引开${argOf(node, 'on', ctx)}`, `用${argOf(node, 'with', ctx)}引开${argOf(node, 'on', ctx)}`)
        case 'back_away': return verb(`从${argOf(node, 'on', ctx)}跟前退开了`, `从${argOf(node, 'on', ctx)}跟前退开`, `从${argOf(node, 'on', ctx)}跟前退开`)
        case 'pay_toll': return mood === 'trade' ? `${s}拿${thing}当买路钱`
          : verb(`把${thing}交给了${to}当买路钱`, `会把${thing}交给${to}当买路钱`, `把${thing}交给${to}当买路钱`)
        case 'answer_riddle': return verb(`答了${argOf(node, 'on', ctx)}的谜语`, `答${argOf(node, 'on', ctx)}的谜语`, `答${argOf(node, 'on', ctx)}的谜语`)
        case 'sneak_past': return verb(`从${argOf(node, 'on', ctx)}身边溜了过去`, `从${argOf(node, 'on', ctx)}身边溜过去`, `从${argOf(node, 'on', ctx)}身边溜过去`)
        case 'read': return verb(`读了${argOf(node, 'on', ctx)}上的字`, `读${argOf(node, 'on', ctx)}上的字`, `读${argOf(node, 'on', ctx)}上的字`)
        case 'eat': return verb(`吃了${thing}`, `吃${thing}`, `吃${thing}`)
        case 'drink': return verb(`喝了${thing}`, `喝${thing}`, `喝${thing}`)
        case 'light': return verb(`点着了${argOf(node, 'on', ctx)}`, `点着${argOf(node, 'on', ctx)}`, `点着${argOf(node, 'on', ctx)}`)
        case 'leave': return verb('告辞走了', '告辞走', '告辞走')
        case 'wait': return verb('等着', '等着', '等着')
        default: {
          const meaning = world.behaviors.actions[node.name]?.meaning
          if (meaning) return `${s}${meaning}`
          return `${s}做了一件事（${node.name}）`
        }
      }
    })()
    if (!negated) return body
    // 否定一件事：用“没”的说法，别硬套“不：”。
    const s2 = s
    const negative = {
      give: `${s2}没把${argOf(node, 'thing', ctx)}给${argOf(node, 'to', ctx)}`,
      take: `${s2}没拿${argOf(node, 'thing', ctx)}`,
      drop: `${s2}没放下${argOf(node, 'thing', ctx)}`,
      look: `${s2}没打量${argOf(node, 'on', ctx)}`,
      open: `${s2}没打开${argOf(node, 'on', ctx)}`,
      close: `${s2}没关上${argOf(node, 'on', ctx)}`,
      unlock: `${s2}没打开${argOf(node, 'on', ctx)}的锁`,
      fight: `${s2}没和${argOf(node, 'on', ctx)}动手`,
      read: `${s2}没读${argOf(node, 'on', ctx)}上的字`,
      eat: `${s2}没吃${argOf(node, 'thing', ctx)}`,
      drink: `${s2}没喝${argOf(node, 'thing', ctx)}`,
    }[node.name]
    if (negative) return negative
    const meaning = world.behaviors.actions[node.name]?.meaning
    return meaning ? `${s2}没有${meaning}` : `${s2}没有做这件事（${node.name}）`
  }

  const bodyOf = (sentence, ctx = {}, mood = 'plain') => {
    if (!sentence) return ''
    const content = sentence.content
    const text = content.kind === 'fact'
      ? factBody(content, sentence.negated, ctx)
      : eventBody(content, sentence.negated, ctx, mood)
    return text
  }

  const emoteText = emote => (emote ? `（${grammar.emotes?.list?.[emote] ?? emote}）` : '')

  // 句型决定动词的词形：请求是祈使，许诺、答应是将来，别的是已经发生。
  // 提议、还价说的是“我要给你 / 我拿东西跟你换”，不是“我给过了”。感谢、道歉是过去，不动。
  const MOOD = { request: 'imperative', promise: 'future', agree: 'future', refuse: 'refuse', threaten: 'intent', propose: 'future', bargain: 'trade' }

  /**
   * 一句话变成给玩家看的中文。speaker / listener 是人的 id（'player' 就是玩家）。
   * 名称里说的“你”指玩家，所以玩家自己说话时正文里用“我”。
   */
  function sentenceText(sentence, speakerId, listenerId, tense) {
    if (!sentence) return ''
    const type = sentence.type
    // 玩家说“告诉”时，外面那层是「你跟伊瑟说……」，所以正文里的自己写成“你”
    // （不然会变成「你把我知道…的事…」）；别人说“告诉”是带引号的直述，正文照旧用“我”。
    // 判据是**说话人是谁**，不是句型：主语是说话人本人时，谁都该说“我”。
    const ctx = type === 'tell' && speakerId === 'player'
      ? {}
      : { speaker: speakerId, listener: listenerId }
    const body = bodyOf(sentence, ctx, tense ?? MOOD[type] ?? 'plain')
    const who = speakerId === undefined ? '它' : name(speakerId)
    const listener = listenerId === undefined ? null : name(listenerId)
    const to = listener ? `对${listener}` : ''
    const emote = emoteText(sentence.emote)
    const label = grammar.sentence_types?.[type]?.name ?? DEFAULT_MEANINGS[type] ?? type
    const quote = `「${body}`
    // 道谢、答应、许诺、夸奖、道歉：说出口的时候对方已经知道是什么事了，
    // 再把“发生了什么”原样念一遍不像人话（“小蒂道谢：「你把面包给了我。」”）。
    // 这几类只出动词和对象。
    const ACTION_ONLY = {
      thank: () => `${who}${emote}${listener ? `向${listener}` : ''}道谢。`,
      agree: () => `${who}${emote}答应了${listener ?? ''}。`,
      promise: () => `${who}${emote}${listener ? `向${listener}` : ''}许诺：${quote}。」`,
      praise: () => `${who}${emote}夸了${listener ?? '人'}。`,
      apologize: () => `${who}${emote}${listener ? `向${listener}` : ''}道歉。`,
    }
    if (ACTION_ONLY[type]) return ACTION_ONLY[type]()
    // 玩家说“告诉”的时候别写成播报：说一件事用「你跟X说……」，说一件做过的事用「你把……的事跟X说了」。
    if (type === 'tell' && speakerId === 'player') {
      const isFact = sentence.content?.kind === 'fact'
      if (isFact) return `${who}${emote}跟${listener ?? '人'}说${body}。`
      // 玩家主语的事件，body 本身已经是「你把铜币给了玛尔塔」开头——再拼一个「把」
      // 就变成「你把你把铜币给了玛尔塔的事跟玛尔塔说了」。review 里那句就是这么来的。
      if (typeof body === 'string' && body.startsWith('你')) {
        return `${body}的事${listener ? `跟${listener}说了` : '说了'}。`
      }
      return `${who}${emote}把${body}的事${listener ? `跟${listener}说了` : '说了'}。`
    }
    switch (type) {
      case 'tell': return `${who}${emote}告诉${listener ?? '人'}：${quote}。」`
      case 'ask': return `${who}${emote}问${listener ?? ''}：${quote}？」`
      case 'answer': return `${who}${emote}回答：${quote}。」`
      case 'request': return `${who}${emote}请${listener ?? '人'}：${quote}。」`
      case 'refuse': return `${who}${emote}不答应：${quote}。」`
      case 'greet': return `${who}${emote}跟${listener ?? '人'}打招呼：${quote}。」`
      case 'farewell': return `${who}${emote}跟${listener ?? '人'}告辞：${quote}。」`
      default: return `${who}${emote}${label}${listener ?? ''}：${quote}。」`
    }
  }

  /** 解析一句话的文字，失败返回 null。 */
  function readLine(line, context) {
    try { return parse(line, grammar, context) } catch { return null }
  }

  function readContent(text) {
    try { return parseContent(text, grammar) } catch { return null }
  }

  /** 一句话的正文（不含“谁告诉谁”），给菜单和日志用。 */
  function lineBody(line, ctx) {
    const sentence = readLine(line)
    return sentence ? bodyOf(sentence, ctx) : line
  }

  function factText(text) {
    const content = readContent(text)
    if (!content) return String(text)
    return content.content.kind === 'fact' ? factBody(content.content, content.negated) : eventBody(content.content, content.negated)
  }

  const eventText = factText

  function directionText(direction) {
    return DIRECTIONS[direction] ?? direction
  }

  return { termName, factBody, eventBody, bodyOf, sentenceText, readLine, readContent, lineBody, factText, eventText, directionText, word, name }
}
