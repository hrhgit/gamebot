// **专门的话要挂在专门的请求上。**
//
// 现状：16 条 `voice_*_request` 的触发是 `{request: $what}`（任何请求都进来），
// 而台词是口吻范例里为**某一件具体的事**写的那一句：
//
//   voice_child_ti_request  「带你去？那你得给我点什么。」
//   ← 玩家一开口要铜币，她就说起带路。
//
// 做法（跑在 `gen-voice-rules` + `attach-voice-text` 之后）：
//   · 范例里那条 `line` 是**具体的事**（点了东西/人/地方）→ 触发收窄成那件事，
//     这样“没铁我拿什么打”只在“把铁锭给我”时出现；
//   · 范例里那条 `line` 的具体内容恰恰是**玩家常说的那件事**、而台词讲的是别的事
//     （小蒂的“带路”）→ 换成一句泛化的回答，把原句留作素材。
//
//   node tools/fix-request-voices.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const rulesPath = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(rulesPath, 'utf8'))
const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))

const byText = new Map()
const collect = node => {
  if (Array.isArray(node)) return node.forEach(collect)
  if (!node || typeof node !== 'object') return
  if (typeof node.says === 'string') byText.set(node.says, node)
  for (const value of Object.values(node)) collect(value)
}
collect(examples)

// 语法里生不出来的请求（“带路”）：那句话只能是泛化回答，原句归素材。
const UNSPEAKABLE_SHAPES = [/^被请求（带路）$/]
const GENERIC_REPLACEMENT = {
  'char:child_ti': '（她把手里那根草绳绕了两圈。）你先说说，你要那个干什么。',
}

const SPECIFIC = /item:|char:|loc:|role:|secret:/
// `request` 的内容只能是动作：give / take / open。范例里偶尔写成事实（`{tell: not locked(...)}`），
// 那就按它的意思换成对应的请求（问的是“这扇门锁不锁”，请求的是“让我过去”）。
const REQUEST_VERBS = new Set(['give', 'take', 'open'])
const AS_REQUEST = { tell: 'open', answer: 'open' }

let narrowed = 0
let generalized = 0
const skipped = []

for (const rule of doc.rules) {
  if (!String(rule.id).startsWith('voice_') || !/_request$/.test(rule.id)) continue
  const text = rule.then?.[0]?.text
  if (!text) continue
  const source = byText.get(text)
  if (!source) { skipped.push(`${rule.id}（范例里找不到这句）`); continue }
  const shape = String(source.shape ?? '')
  const line = String(source.line ?? '')

  const who = String(rule.who ?? '')
  if (UNSPEAKABLE_SHAPES.some(pattern => pattern.test(shape))) {
    rule.when = { heard: '{request: $what}' }
    rule.then = [{ say: '{refuse nod: $what}', to: '$speaker', text: GENERIC_REPLACEMENT[who] ?? text }]
    rule.meaning = `被请求任何事：泛化的回答（原句是回答“${shape.replace(/^被请求（|）$/g, '')}”的，语法里没有那个说法）`
    generalized++
    continue
  }

  if (!SPECIFIC.test(line)) continue // 本来就没点具体的事，别动

  const verb = /^\{([a-z]+):/.exec(line)?.[1]
  if (!verb) { skipped.push(`${rule.id}（认不出 line 的动作）`); continue }
  const requestVerb = REQUEST_VERBS.has(verb) ? verb : 'open'
  const content = line.replace(/^\{[a-z]+:\s*/, '').replace(/\}$/, '')
  const selfContent = content.replace(/^player:\s*/, '$self: ')

  rule.when = { heard: `{request: ${selfContent}}` }
  rule.then = [{ say: `{${verb} nod: ${selfContent}}`, to: '$speaker', text }]
  rule.meaning = `被请求（${shape}）：${source.says}`
  narrowed++
}

writeJsonAtomic(rulesPath, doc)
console.log(`收窄 ${narrowed} 条、改成泛化回答 ${generalized} 条${skipped.length ? `；跳过 ${skipped.length}：${skipped.join('、')}` : ''}。`)
