// 按人排数字：把每个菜单里所有【年数/岁数/数量】按人列出来，方便一眼看出打架。
//   node records/notes/a6-numbers.mjs          # 我这两份分件、我的人
//   node records/notes/a6-numbers.mjs ji      # 只看某一个人
// **它存在的理由（a6-448）：我查了五次数字冲突，而每一次都是【手动 grep + 肉眼排】**。
import { readFileSync } from 'node:fs'

const WHO = process.argv[2] || null
const PARTS = [
  { file: 'content/parts/a6-watch.json', menus: ['menu:ji', 'menu:wei_qi', 'menu:bei_en'] },
  { file: 'content/parts/a6-field.json', menus: ['menu:lao_jian', 'menu:west_field', 'menu:seed_sack'] },
]
const NUM = /[一二三四五六七八九十百]+(?:年|岁|个|回|天|次|里|旬|时辰)/g

for (const p of PARTS) {
  const j = JSON.parse(readFileSync(p.file, 'utf8'))
  for (const mid of p.menus) {
    const m = (j.menus || []).find(x => x.id === mid)
    if (!m) continue
    if (WHO && !mid.includes(WHO)) continue
    const rows = []
    const walk = (o) => { for (const x of o || []) { if (Array.isArray(x.options)) { walk(x.options); continue }
      const t = x.text || ''
      for (const q of t.match(/[^。」\n]{0,14}[一二三四五六七八九十]+(?:年|岁|天|次|回|时辰|里)[^。」\n]{0,14}/g) || []) rows.push([x.id, q.trim()])
    } }
    walk(m.options)
    if (!rows.length) continue
    console.log('')
    console.log('=== ' + mid + '（' + rows.length + ' 处提年/岁）')
    for (const [id, q] of rows) console.log('  ' + id.padEnd(34) + ' ' + q.slice(0, 60))
  }
}
console.log('')
console.log('（看得时候问三句：① 同一个数是不是一个意思 ② 外貌和自述是不是一个人 ③ 模糊词和精确词混没混）')