// 括号有没有收好：玩家看到的每一段字，左括号和右括号必须一样多。
//
//   node checks/a1-brackets.mjs
//
// 试玩 47 两个玩家都报了这一类：「（划痕不是一天刻出来的：前头的深……」——**左括号开了、
// 右括号没关**，读起来像编辑残留。这不是文笔问题：括号在中文里是"这一段是旁白/动作"的记号，
// 少一个就是把两层话混在一起。
//
// 扫的地方：`rules/*.json` 里每条规则 `then` 的 `text`，以及 `content/voice_examples.json` 的台词。
import { readFileSync, readdirSync } from 'node:fs'

const problems = []
let scanned = 0
const OPEN = '（'
const CLOSE = '）'
const count = (text, mark) => [...String(text)].filter(char => char === mark).length

const check = (where, text) => {
  if (typeof text !== 'string' || !text) return
  scanned += 1
  const open = count(text, OPEN)
  const close = count(text, CLOSE)
  if (open !== close) {
    const head = text.replace(/\s+/g, ' ').slice(0, 46)
    problems.push(`${where}：左括号 ${open} 个、右括号 ${close} 个（差 ${open - close}）——「${head}…」`)
  }
}

for (const name of readdirSync(new URL('../rules', import.meta.url))) {
  if (!name.endsWith('.json')) continue
  const doc = JSON.parse(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8'))
  for (const rule of doc.rules ?? []) {
    for (const step of rule.then ?? []) check(`${name} · ${rule.id}`, step.text)
  }
}

try {
  const voice = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
  for (const [id, person] of Object.entries(voice.characters ?? {})) {
    for (const line of person.lines ?? []) check(`voice_examples · ${id}`, line.text ?? line.says)
  }
} catch { /* 没有这个文件就跳过 */ }

console.log(`看了 ${scanned} 段玩家会看到的字。`)
console.log(problems.length ? `\n括号没收回来的 ${problems.length} 处：` : '\n括号都收好了。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
