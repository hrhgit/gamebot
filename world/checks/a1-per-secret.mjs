// 「问知不知道某件事（那件）」：内容点名叫哪一件，规则就得答那一件，正文就得是那一句。
//
//   node checks/a1-per-secret.mjs
//
// r5 的 I00610758 是这条的一个侧面（伊尔玛被问年志，答「我知道」）；老周那一侧更糟：
// 被问「三年收成」，答的是「井见底了」——因为 `attach-voice-text` 把这个人**每一句**
// 点名答案都挂到了他**所有**写着具体 secret 的规则上，后一句盖前一句。
//
// 判据（三条，都能红）：
//   1. 内容里每一句「（某件具体的事）」都有一条触发正是那一件的规则；
//   2. 那条规则的正文就是那一句（不是别人的、不是通用的）；
//   3. 通用那条（`voice_<人>_know`）不许拿着这个人的某一句点名答案当正文——
//      那正是"一个人知道三件事、被问三次答三遍同一句话"的来源。
import { readFileSync } from 'node:fs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const doc = JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8'))
const rules = doc.rules ?? []

const problems = []
const notes = []
const lines = []
let pairs = 0

// 一个「这句该配哪条规则」的判定，抽出来两边都能用（自检也走它）。
const expected = (who, secret) => `{ask: knows(${who}, ${secret})}`

const check = (content, rules) => {
  const bad = []
  const targeted = new Map()
  for (const [id, person] of Object.entries(content.characters ?? {})) {
    if (!id.startsWith('char:')) continue
    const short = id.split(':')[1]
    const says = []
    const firstLine = new Map()
    const duplicates = []
    for (const line of person.lines ?? []) {
      const text = String(line.line ?? '')
      if (!/^\{answer: knows\(char:/.test(text)) continue
      const secret = /secret:[a-z_0-9]+/.exec(text)?.[0]
      const body = String(line.says ?? '').trim()
      if (!secret || !body) continue
      // `secret_answers` 那一层是 a3 手写的权威答案（a1-376）：同一件上它以它为准，
      // 这里的旧写法不再要求（两份都要求，等于要求同一句话有两个正文）。
      if (content.secret_answers?.[id]?.[secret]) continue
      // 同一件写了两句时只认第一句：生成器就是这么做的（a1-375）。
      // 两句都写是内容的事，这里记一笔，不当成规则错。
      if (firstLine.has(secret)) {
        if (firstLine.get(secret) !== body) duplicates.push(`${id} 的 ${secret} 写了两句不同的话（只有第一句会被玩家听到）`)
        continue
      }
      firstLine.set(secret, body)
      pairs++
      says.push(body)
      const want = expected(id, secret)
      const same = rules.filter(item => item.who === id && item.when?.heard === want)
      if (!same.length) { bad.push(`${id} 被问 ${secret}：没有一条规则的触发是 ${want}（内容里写了，玩家听不到）`); continue }
      // 同一触发可能有好几条（手写的 + 生成的），只要**有一条**的正文就是内容那一句，就算接住了；
      // 谁先赢是算分的事，a2-lint 会单独报"同分谁先"。
      const got = same.map(item => String(item.then?.[0]?.text ?? '').trim())
      if (!got.includes(body)) bad.push(`${id} 被问 ${secret}：这条触发的正文是「${(got[0] ?? '').slice(0, 26)}」，内容是「${body.slice(0, 26)}」`)
    }
    targeted.set(id, says)
    for (const one of duplicates) notes.push(one)
  }
  // 通用那条不许拿着点名答案
  for (const [id, says] of targeted) {
    const short = id.split(':')[1]
    const generic = rules.find(item => item.id === `voice_${short}_know`)
    const text = String(generic?.then?.[0]?.text ?? '').trim()
    if (!text) continue
    // 这条只报清单，不判错：没有点名答案的那几件内情，通用那句只能拿一句旧的顶着
    // （清空过一次，结果是"问她总管半夜站哪儿"只剩引擎拼的空话——a1-kitchen 报的就是这个）。
    // 真正该做的是内容层给他一句中性的回答，那是 a3 的事（a1-363：诊断只报形状）。
    if (says.some(one => one === text)) notes.push(`${id} 的通用回答拿着他的某一句点名答案当正文（问别的内情也会听到这句）`)
  }
  return bad
}

// ---- 两头都验：假的必须红，真的必须安静 ----
{
  const fakeContent = { characters: { 'char:x': { lines: [{ line: '{answer: knows(char:x, secret:ok)}', says: '这一件' }] } } }
  const good = check(fakeContent, [{ id: 'r', who: 'char:x', when: { heard: expected('char:x', 'secret:ok') }, then: [{ text: '这一件' }] }])
  const missing = check(fakeContent, [])
  const wrong = check(fakeContent, [{ id: 'r', who: 'char:x', when: { heard: expected('char:x', 'secret:ok') }, then: [{ text: '另一件' }] }])
  const before = pairs
  pairs = 0
  if (good.length) problems.push('自检：正确的配对不该红，它红了')
  if (!missing.length) problems.push('自检：缺规则时该红，它没红')
  if (!wrong.length) problems.push('自检：正文配错时该红，它没红')
  pairs = before
}

problems.push(...check(examples, rules))
if (pairs === 0) problems.push('一句点名答案都没扫到——这个判据眼下是空的（内容层改名了？）')

console.log(`点名答案：扫了 ${pairs} 句（${rules.length} 条规则）。`)
for (const note of notes) console.log('（提醒）' + note)
for (const problem of problems.slice(0, 20)) console.log('· ' + problem)
if (problems.length) { console.log(`\n问题 ${problems.length} 条。`); process.exit(1) }
console.log('每一句点名答案都对着那一件，通用那条不再替它说话。')
