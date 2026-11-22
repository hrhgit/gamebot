// 夜里那一格的描写，和那一格上站着谁，放在一起看。
//
// 这是“报告”，不是“检查”：它只把候选列出来，判给人。
//
// 为什么不能做成检查：
//   · 同方向的错有两种——“描写许诺了一个不在那儿的人”（门洞里坐着守门人）和
//     “描写否认了在那儿的人”（最前面跪着的位置空着，而有人跪着）；
//   · 而“没有人收”“没有人睡在上面”这种是“没人做某事”，不是“没人”——
//     机器分不清，会报一堆假警。**分不清的判据，别假装能判。**
//
//   node tools/audit-night-crowds.mjs
import { readFileSync, readdirSync } from 'node:fs'

const world = { locations: {}, characters: {} }
for (const file of readdirSync('data/world').sort()) {
  const data = JSON.parse(readFileSync(`data/world/${file}`, 'utf8'))
  if (data.locations) Object.assign(world.locations, data.locations)
  if (data.characters) Object.assign(world.characters, data.characters)
}

const extra = (() => {
  try { return JSON.parse(readFileSync('content/night_descs.json', 'utf8')).places ?? {} } catch { return {} }
})()

const nightOf = (id, location) => extra[id] ?? location?.desc?.night ?? null
const name = (id) => world.locations[id]?.name ?? world.characters[id]?.name ?? id

// 谁站在哪儿
const crowd = new Map()
for (const [id, person] of Object.entries(world.characters)) {
  if (!person?.at) continue
  if (id === 'char:player') continue
  const list = crowd.get(person.at) ?? []
  list.push(name(id))
  crowd.set(person.at, list)
}

// 会让人停下来看一眼的说法（只用来排序：先看这些）
const suspicious = [/没有人(?![\u4e00-\u9fa5])/, /空着/, /无人/, /一个人也没有/, /没有一个人/]

const rows = []
for (const [id, location] of Object.entries(world.locations)) {
  const night = nightOf(id, location)
  const people = crowd.get(id) ?? []
  if (!night || !people.length) continue
  const hits = suspicious.filter(pattern => pattern.test(night))
  rows.push({ id, night, people, hits })
}

rows.sort((a, b) => b.hits.length - a.hits.length)

console.log(`有夜景、又有人站着的地方：${rows.length} 处（共 ${Object.keys(world.locations).length} 格）`)
for (const row of rows) {
  const flag = row.hits.length ? `  ← 说了“没有人/空着”，值得看一眼` : ''
  console.log(`\n· ${name(row.id)}（站着：${row.people.join('、')}）${flag}`)
  console.log(`  ${row.night}`)
}
console.log('\n这只是报告：机器分不清“没有人”和“没有人做某事”，判断留给人。')
