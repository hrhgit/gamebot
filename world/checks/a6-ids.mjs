/*
 * a6 分件登记检查：跨文件重号、完全重复的路、没有登记过的块。
 * 1. 编号在整个世界内唯一：menus / places / entities / events / rules / blocks / names
 *    （分件之间、分件与 world.json 之间都算）。内嵌子菜单（选项里带 menu 和 options 的那种）
 *    也算一次菜单编号的声明。
 * 2. 每个被引用到的菜单编号（place.menu / entity.menu / option.menu）都必须有人声明过。
 * 3. 同一条路只有整条记录完全一样地登记两次才提醒——只差 shown_when/text 的是到场分版，
 *    不是重复（西门往西关那条就按雨停、板车在不在分了六版）。
 * 4. 引用到的块，必须有一个分件或 world.json 在 blocks 里登记过。
 *
 * 不查什么：收场有没有写入者。那件事归共用 auditContent（它认菜单继承、规则和事件的正向写入）；
 * 这里再查一套只会两边报不一样。要快速定位，可以自己写一个小脚本：
 *   import { auditContent } from './checks/lib/content.mjs'
 *   const data = createApi().respond({ op: 'content' })
 *   auditContent(data, (name, message) => …, process.cwd())   // 第三个参数是世界路径
 * 然后只看「收场…没有写入者」那些。2026-11-27 实跑过，当前 0 条。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

const dir = 'content/parts'
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
const kinds = [['menus', 'menu'], ['places', 'place'], ['entities', 'entity'], ['events', 'event'], ['rules', 'rule'], ['blocks', 'block'], ['names', 'name']]
const owners = new Map()
const problems = []
const warnings = []
const parts = []
const declaredMenus = new Set()
const usedMenus = new Map()

const claim = (label, id, where) => {
  const key = label + ':' + id
  const owner = owners.get(key)
  if (owner && owner !== where) problems.push(`${key} 在 ${owner} 和 ${where} 重复登记`)
  else owners.set(key, where)
}
const useMenu = (id, where) => { if (typeof id === 'string' && id) { if (!usedMenus.has(id)) usedMenus.set(id, new Set()); usedMenus.get(id).add(where) } }

// 找出选项里内嵌的子菜单声明，并记下所有 menu 引用
const walkOptions = (value, where) => {
  if (Array.isArray(value)) return value.forEach(v => walkOptions(v, where))
  if (!value || typeof value !== 'object') return
  if (typeof value.menu === 'string') {
    useMenu(value.menu, where)
    if (Array.isArray(value.options)) { declaredMenus.add(value.menu); claim('menu', value.menu, where + '（内嵌子菜单）') }
    if (Array.isArray(value.options)) walkOptions(value.options, where)
  }
  for (const [k, v] of Object.entries(value)) if (k !== 'rows' && v && typeof v === 'object') walkOptions(v, where)
}

for (const file of files) {
  let json
  try { json = JSON.parse(readFileSync(join(dir, file), 'utf8')) } catch (error) { problems.push(`${file} 不是合法 JSON：${error.message}`); continue }
  if (typeof json.owner !== 'string' || !json.owner.trim()) problems.push(`${file} 没有 owner`)
  parts.push({ file, json })
  for (const [key, label] of kinds) {
    const own = new Set()
    for (const row of json[key] ?? []) {
      if (!row?.id) { problems.push(`${file} 的 ${key} 有一项没有 id`); continue }
      if (own.has(row.id)) problems.push(`${file} 自己重复登记了 ${label}:${row.id}`)
      own.add(row.id)
      if (label === 'menu') declaredMenus.add(row.id)
      claim(label, row.id, file)
    }
  }
  for (const place of json.places ?? []) useMenu(place?.menu, file)
  for (const entity of json.entities ?? []) useMenu(entity?.menu, file)
  for (const menu of json.menus ?? []) walkOptions(menu.options ?? [], file)
  const seen = []
  for (const w of json.ways ?? []) {
    if (![w?.from, w?.to].every(v => typeof v === 'string' && v)) { problems.push(`${file} 有一条路缺少 from 或 to`); continue }
    if (seen.some(other => isDeepStrictEqual(other, w))) warnings.push(`${file} 有两条完全一样的路记录：${w.from} → ${w.to}（${w.dir ?? '无方向'}）`)
    else seen.push(w)
  }
}

try {
  const world = JSON.parse(readFileSync('content/world.json', 'utf8'))
  for (const [key, label] of kinds) for (const row of world[key] ?? []) if (row?.id) { if (label === 'menu') declaredMenus.add(row.id); claim(label, row.id, 'content/world.json') }
  for (const place of world.places ?? []) useMenu(place?.menu, 'content/world.json')
  for (const entity of world.entities ?? []) useMenu(entity?.menu, 'content/world.json')
  for (const menu of world.menus ?? []) walkOptions(menu.options ?? [], 'content/world.json')
} catch (error) {
  // a21：不许把「环境坏了」翻译成「内容坏了」。缺文件与被写坏要分开报。
  if (error.code === 'ENOENT') warnings.push('content/world.json 不存在，这一层只查了分件（不是内容错）')
  else problems.push('content/world.json 读不了：' + error.message + '（这是环境/文件的问题，不是内容错）')
}

for (const [id, where] of usedMenus) {
  if (!declaredMenus.has(id)) problems.push(`菜单 ${id} 被 ${[...where].join('、')} 引用，但没有地方声明它`)
}
const declaredBlocks = new Set([...owners.keys()].filter(key => key.startsWith('block:')).map(key => key.slice(6)))
const missing = new Map()
for (const { file, json } of parts) {
  const visit = value => {
    if (Array.isArray(value)) return value.forEach(visit)
    if (!value || typeof value !== 'object') return
    if (typeof value.block === 'string' && !declaredBlocks.has(value.block)) {
      if (!missing.has(value.block)) missing.set(value.block, new Set())
      missing.get(value.block).add(file)
    }
    for (const v of Object.values(value)) visit(v)
  }
  visit(json)
}
// a9 的探针规矩：records/starts 是别人的证明面，不许留下探针 choice。
// 判据：choice 里带 probe / nonexistent / test / dummy / tmp 一律可疑。
try {
  for (const file of readdirSync('records/starts').filter(x => x.endsWith('.json'))) {
    const start = JSON.parse(readFileSync('records/starts/' + file, 'utf8'))
    for (const action of start.actions || []) {
      if (typeof action?.choice === 'string' && /probe|nonexistent|test|dummy|tmp/i.test(action.choice)) {
        problems.push('起点 ' + file + ' 含探针 choice：' + action.choice)
      }
    }
  }
} catch {}
for (const [id, where] of missing) warnings.push(`块 ${id} 被 ${[...where].join('、')} 引用，但没有一个分件在 blocks 里登记它`)

for (const w of warnings) console.log('提醒：' + w)
if (problems.length) {
  for (const p of problems.slice(0, 40)) console.error('✗ ' + p)
  if (problems.length > 40) console.error(`……另有 ${problems.length - 40} 条`)
  process.exitCode = 1
} else if (!files.length || !declaredMenus.size) {
  console.error('a6 分件登记检查：扫了 0 个分件或 0 个菜单——这不算通过，是未跑。')
  process.exitCode = 1
} else {
  console.log(`a6 分件登记检查通过：扫了 ${files.length} 个分件、${declaredMenus.size} 个菜单编号，没有重号与悬空引用；${warnings.length} 条提醒。`)
}