// 把 a3 写的口吻范例（content/voice_examples.json 里的 says）挂到规则的 say 上，作为 text。
//
// 规则的 say 是结构化的一句话（进记忆、参与 heard/saw 匹配、进 replies），text 只决定玩家看到的文字。
// 引擎还没认 text 的时候，这个字段是被忽略的，不影响任何检查；认了之后立刻生效。
//
//   node tools/attach-voice-text.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 范例里的 shape → 规则 id 的后半截
// 范例里的 shape → 规则 id 的后半截。a3 会在括号里写具体是哪件事（“问知不知道某件事（戒指）”），
// 所以按前缀认，不要求一字不差。
const shapes = {
  '问在哪': 'where',
  '问想要什么': 'wants',
  '问是什么身份': 'role',
  '问怕什么': 'fear',
  '被请求': 'request',
  '问知不知道某件事': 'know',
}
const kindOf = shape => {
  if (shapes[shape]) return shapes[shape]
  const hit = Object.keys(shapes).find(key => shape.startsWith(key))
  return hit ? shapes[hit] : null
}

let attached = 0
const missing = []
// 每一句挂到了哪儿：'generic' 或某个具体的 secret id。这样"一句盖三件事"才不会悄悄发生。
const placed = new Map()
for (const [id, person] of Object.entries(examples.characters ?? {})) {
  const short = id.split(':')[1]
  for (const line of person.lines ?? []) {
    const kind = kindOf(line.shape)
    if (!kind) continue
    // **点名的那一句只能挂到点名的那一条规则上**（a1-373）。
    // 以前这里把「问知不知道某件事（收成）」和「（井）」两句都挂到这个人**所有**写着
    // 具体 secret 的规则上，后一句盖前一句——老周被问三年收成，答的是「井见底了」。
    const target = kind === 'know' ? /secret:[a-z_0-9]+/.exec(String(line.line ?? ''))?.[0] : null
    if (target) {
      const want = `{ask: knows(${id}, ${target})}`
      const own = doc.rules.find(item => item.who === id && item.when?.heard === want)
      if (own?.then?.length) { own.then[0].text = line.says; attached++ }
      else missing.push(want)
      placed.set(`${id}|know`, 'targeted')
      continue
    }
    const rule = doc.rules.find(item => item.id === `voice_${short}_${kind}`)
    if (rule && rule.then?.length) {
      rule.then[0].text = line.says
      // “被请求”那类要跟着范例的态度走：他说“行”就记成 agree，他说“不行”就记成 refuse
      if (kind === 'request' && typeof rule.then[0].say === 'string') {
        const agreeing = typeof line.line === 'string' && line.line.startsWith('{agree')
        const emote = /\{(?:refuse|agree)\s+(\w+):/.exec(rule.then[0].say)?.[1]
        // 触发词里没有 `$what`（"被请求（打东西）"这种点了名的）时不能写 `$what`：
        // 没人给它值，引擎会静默把这句丢掉（a1-374）。这时用触发词里那件事本身。
        const heard = String(rule.when?.heard ?? '')
        const subject = /^\{request:\s*(.+)\}$/.exec(heard.trim())?.[1]?.trim()
        const tail = subject && !subject.includes('$what') ? subject : '$what'
        rule.then[0].say = `{${agreeing ? 'agree' : 'refuse'}${emote ? ` ${emote}` : ''}: ${tail}}`
      }
      if (kind === 'know') placed.set(`${id}|know`, 'generic')
      attached++
    } else {
      missing.push(`voice_${short}_${kind}`)
    }
  }
}

// 只有点名句子的人：通用那条**拿第一句点名答案兜底**，不清空。
// （清空过一次，结果是"问她总管半夜站哪儿"只剩引擎拼的空话——a1-kitchen 那条检查报的就是这个。）
// 这不是最优解：通用回答仍然会替"没有写过点名答案的那件内情"说话。
// 所以 `checks/a1-per-secret.mjs` 会把这类人列成"待人工核"的清单：他该有一句中性的回答（内容层的事）。
let cleared = 0
for (const [key, place] of placed) {
  if (place !== 'targeted') continue
  const [id, kind] = key.split('|')
  const short = id.split(':')[1]
  const rule = doc.rules.find(item => item.id === `voice_${short}_${kind}`)
  if (!rule?.then?.[0]) continue
  const first = (examples.characters?.[id]?.lines ?? [])
    .filter(line => kindOf(line.shape) === kind && String(line.line ?? '').includes('secret:'))
    .map(line => String(line.says ?? '').trim())
    .find(Boolean)
  if (!first) continue
  if (rule.then[0].text !== first) { rule.then[0].text = first; cleared++ }
}

writeJsonAtomic(path, doc)
console.log(`挂上 ${attached} 句口吻；没有对应规则的：${missing.length ? missing.join('、') : '无'}；只有点名句子的人用第一句做通用兜底 ${cleared} 条`)
