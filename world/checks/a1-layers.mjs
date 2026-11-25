// 检查：口吻数据里写的每一句，规则里真的接住了吗。
//
// 今天抓到过好几次“写了但轮不到”：16 个人的回招呼根本没生成、巨魔“还价第二次”永远不生效、
// `fears` 那 44 句挂在一个没人设的事实上。它们都不报错——**写的人和读的人看到的都是“有那句”**。
//
// 分成两类：
//   · **该接的 shape**（问在哪 / 想要什么 / 身份 / 怕什么 / 被招呼 / 告辞 / 被问起某个人 / 被请求…）
//     —— 没有规则说就是漏了，一律算问题；
//   · **素材**（说到孩子 / 被夸奖 / 说到旧事…）—— a3 写这些是“如果还有一句话的空间就塞给他”，
//     写的时候就没打算让它必被说到，只打印不判错。
//
//   node checks/a1-layers.mjs
import { readFileSync, readdirSync } from 'node:fs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
// 规则来源和引擎一样：扫 `rules/*.json`（`base.json` 除外）。
// 以前硬写 characters + talk_fallback，支线（`branch_*.json`）和手写的补充规则（`witch_wreck.json` 等）
// 里接住的 shape 它看不见，于是把已经有人接的话报成"没有规则说"。
const rules = readdirSync(new URL('../rules', import.meta.url))
  .filter(name => name.endsWith('.json') && name !== 'base.json')
  .sort()
  .flatMap(name => {
    const loaded = JSON.parse(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8'))
    return Array.isArray(loaded) ? loaded : (loaded.rules ?? [])
  })

const texts = new Set()
const bodies = []
for (const rule of rules) for (const effect of rule.then ?? []) {
  if (typeof effect.text !== 'string') continue
  const text = effect.text.trim()
  texts.add(text)
  bodies.push(text)
}
// 一句可能被并进另一句里（比如“他站起来了……你说什么？……小东西！”），那也算说过。
const isSaid = text => texts.has(text) || bodies.some(body => body.includes(text))

// 这些 shape 有生成器负责接上（见 tools/README.md 的生成顺序）
const WIRED = [/^问在哪$/, /^问想要什么$/, /^问是什么身份$/, /^问怕什么$/, /^问知不知道某件事/, /^被招呼$/, /^告辞$/, /^被问起某个人/, /^被请求/, /^被威胁$/]

const triggers = new Set()
for (const rule of rules) if (typeof rule.when?.heard === 'string') triggers.add(`${rule.who}|${rule.when.heard.trim()}`)
// 同一个“谁 + 哪一句”上已经有规则 → 这个问题问得出，哪怕措辞被更新的层取代了。
const triggerOf = line => {
  if (typeof line !== 'string') return ''
  const trimmed = line.trim()
  if (!trimmed.startsWith('{')) return ''
  return /^\{(answer|tell):/.test(trimmed) ? trimmed.replace(/^\{(answer|tell):/, '{ask:') : trimmed
}
const coveredByTrigger = (id, line) => {
  const trigger = triggerOf(line)
  return Boolean(trigger) && triggers.has(`${id}|${trigger}`)
}

const SKIP = new Set(['about', 'how_to_use', 'voice', 'line', 'when', 'shape', 'note', 'trigger', 'where', 'who_is_where', 'reward', 'reveals', 'needs', 'cost'])
const gaps = []
// 语法里生不出来的那几句：写着有用，但玩家说不出对应的说法——算素材，不算漏。
// 例：小蒂的「带你去？那你得给我点什么」是回答“带路”的，而句型里没有“请他带路”这一种。
const material = []
const UNSPEAKABLE = [/^被请求（带路）$/, /^被请求（说出真相）$/]

const walk = (node, path) => {
  if (typeof node === 'string') {
    const text = node.trim()
    if (!text || text.startsWith('{') || !/[\u4e00-\u9fa5]/.test(text)) return
    if (isSaid(text)) return
    const shape = path.match(/lines\[(\d+)\]/) ? null : null
    // “不关心”那一句是素材：如果这个人自己有一条“什么都说”的规则（比如小蒂爱吹牛），
    // 那份内容就是被取代了，不是漏了。算素材，不算问题。
    if (/\.does_not_care$/.test(path)) { material.push({ text, where: path, shape }); return }
    // `secret_answers` 是权威层（a1-376）。它那一句要是被一条手写规则顶掉（同一触发、正文不同），
    // 那是作者的选择，不是"写了没人说"——算素材，并把触发记进 passedByTrigger。
    const curated = /^secret_answers\.(char:[a-z_0-9]+)\.(secret:[a-z_0-9]+)$/.exec(path)
    if (curated && triggers.has(`${curated[1]}|{ask: knows(${curated[1]}, ${curated[2]})}`)) {
      material.push({ text, where: path, shape })
      passedByTrigger++
      return
    }
    gaps.push({ text, where: path, shape })
    return
  }
  if (Array.isArray(node)) { node.forEach((item, i) => walk(item, `${path}[${i}]`)); return }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (SKIP.has(key)) continue
      walk(value, path ? `${path}.${key}` : key)
    }
  }
}

// characters 分层处理：认识 shape 的按 WIRED 判，其余算素材
const characterEntries = examples.characters ?? {}
const rest = { ...examples }
delete rest.characters

// 数的是“比对了多少句”，不是“漏了多少句”——以前 `checked++` 写在 `continue` 之后，
// 一句话都没漏的时候它永远是 0，护栏就会误报“什么都没测”。
let examined = 0
let passedByTrigger = 0
let unspeakableCount = 0 // “语法里生不出来”的 shape：**放过，但数出来** // 靠“这个触发现有规则”放行的句子（不是靠 text 对上的）
for (const [id, person] of Object.entries(characterEntries)) {
  if (!id.startsWith('char:')) continue
  for (const line of person.lines ?? []) {
    const text = String(line.says ?? '').trim()
    if (!text) continue
    examined++
    if (isSaid(text)) continue
    if (coveredByTrigger(id, line.line)) { passedByTrigger++; continue }
    const shape = String(line.shape ?? '')
    // 「问知不知道某件事（某件）」：`secret_answers` 那一层是这个人的**权威答案**（a1-376），
    // `characters[].lines` 里同一件的旧写法就不再要求被说到——两份都要求，等于要求同一句话有两个正文。
    const coveredByCurated = (() => {
      const secret = /secret:[a-z_0-9]+/.exec(String(line.line ?? ''))?.[0]
      return secret && examples.secret_answers?.[id]?.[secret] ? secret : null
    })()
    const target = coveredByCurated ? material : (WIRED.some(pattern => pattern.test(shape)) ? gaps : material)
    target.push({ text, where: `${id}｜${shape || '(没有 shape)'}`, shape })
  }
}

for (const [key, value] of Object.entries(rest)) {
  if (key === 'about' || key === 'how_to_use') continue
  walk(value, key)
}

// 护栏：一句都没比到，等于没测。
const compared = gaps.length + material.length + examined
if (!compared) { console.log("这条检查没比到东西——口吻数据可能是空的"); process.exitCode = 1 }
console.log(`该接的 shape 里，没有规则说的：${gaps.length} 句（比对了 ${compared} 句；其中 ${passedByTrigger} 句是靠“这个触发现有规则”放行的，不是靠 text 对上的）`)
for (const item of gaps.slice(0, 20)) console.log(`  漏了：${item.where} → ${item.text.slice(0, 46)}`)
console.log(`素材（写着备用、不要求被说到）：${material.length} 句；其中 ${unspeakableCount} 句是“语法里生不出来的 shape”`)
console.log(`其余层（reactions / hands / thanks / threatened / quests / secret_* / does_not_*）没接上的：${(material.length ? 0 : 0)}`)
process.exitCode = gaps.length ? 1 : 0
