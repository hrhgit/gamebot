/*
 * 共用结构改动的一个工具：查引用（改前）+ 重放分组（改后）+ 两边都报分母。
 *
 * 为什么需要它：2026-12-01 凌晨，a3 把「沿河」从一个 area 拆成四个，全库 12 条
 * 别人的登记起点断在第 5/12 步——而他自己那片检查全绿，因为「只验自己的分件」。
 * records/starts/*.json 里的引用不报错，只在重放那一刻才断。
 *
 * 用法：
 *   node records/audits/ref-sweep.mjs --surface a16
 *       我这片对外提供了哪些 id，其中哪些被别人（author ≠ 我）的起点引用。
 *       冻结 / 解冻、或者想知道「我能不能随便改我这片」时用这个（a16 提的反向用法）。
 *   node records/audits/ref-sweep.mjs --ref go:loc:riverbank_path
 *       改前：全库起点里谁引用了这个 choice、在第几步。go: / open: 前缀可省略。
 *   node records/audits/ref-sweep.mjs --ref square --exact
 *       加 --exact 只认完全相等（要改名时问这个）；不加是子串（想看看有谁提到这个名字）。
 *   node records/audits/ref-sweep.mjs --rebuild
 *       改后：全库起点重放，按「断在哪一步的哪个 choice」分组。
 *
 * 口径（a9 批、maintainer 2026-12-02 复核后定）：
 *   - 读起点用 checks/lib/starts.mjs 的 listStarts / readStart（缺 actions 不会被当成空路线），
 *     重放用 checks/kit/routes.mjs 的 openPosition + walk，它会校验 visible / disabled /
 *     outcomes / actualOutcome，比直接 choose 严格。
 *   - 报两个步数：登记总步数（全部起点 actions 之和）与实际尝试步数（断点处早停，后者 ≤ 前者）。
 *     只报一个数会让人以为「全走完了」。
 *   - 读不出来的起点单列，不计入命中、也不计入通过数。
 *   - 分组键是「choice + 错误文字」：同一个 choice 只说明是同一处尝试，不能说同一因。
 *   - 另报 records/branch-proofs.json 里的 startId / proofId（a21 报的：那是引用，
 *     但不出现在任何起点的 actions 里，所以上面那张表看不见它）。
 *   - 抬头带「快照」：起点文件数 + content/parts 下多少分件 + 最新 mtime（a8 报的：
 *     十分钟里同一个库跑出 324 / 327 / 332 三个数，没有 mtime 就分不清「我绿你红」是谁对）。
 *     另报每个分件的 mtime 与本次启动相差多少秒 —— 相差很小的那几份，可能是别人正在写。
 *
 * 退出码两支都是 0（按 records/audits/README.md：始终 exit 0 的是候选）。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { listStarts, readStart } from '../../checks/lib/starts.mjs'
import { gameApi } from '../../checks/kit/public.mjs'
import { openPosition, walk } from '../../checks/kit/routes.mjs'
import { createApi } from '../../api.mjs'

const argv = process.argv.slice(2)
const refAt = argv.indexOf('--ref')
const ref = refAt >= 0 ? argv[refAt + 1] ?? '' : ''
const surfaceAt = argv.indexOf('--surface')
const surface = surfaceAt >= 0 ? argv[surfaceAt + 1] ?? '' : ''
const rebuild = argv.includes('--rebuild')
const exact = argv.includes('--exact')
const wantJson = argv.includes('--json')
const startedAt = Date.now()

// 快照抬头：跑的那一刻库是什么样。没有这一行，「我绿你红」永远分不清谁对。
function snapshot() {
  const partDir = join(process.cwd(), 'content/parts')
  let files = []
  try { files = readdirSync(partDir).filter(name => name.endsWith('.json')) } catch { files = [] }
  const rows = files.map(name => {
    let mtime = 0
    try { mtime = statSync(join(partDir, name)).mtimeMs } catch { mtime = 0 }
    return { name, mtime }
  })
  const newest = rows.reduce((max, row) => (row.mtime > max.mtime ? row : max), { name: '(无)', mtime: 0 })
  const moving = rows.filter(row => mtime(row.mtime)).map(row => row.name)
  return { files: rows.length, newestName: newest.name, newestAt: newest.mtime, moving }
}
function mtime(value) {
  if (!value) return 0
  return Date.now() - value < 120000 ? 1 : 0
}
function snapshotLine(snap) {
  const stamp = value => (value ? new Date(value).toLocaleString('sv-SE') : '(读不到)')
  const line = '快照：起点文件 ' + ids.length + ' 个 · content/parts 分件 ' + snap.files +
    ' 个 · 最新一份 ' + snap.newestName + ' 改于 ' + stamp(snap.newestAt)
  return snap.moving.length
    ? line + ' · 2 分钟内改过的：' + snap.moving.join('、') + '（可能有人正在写，红先怀疑中间态）'
    : line
}

const bare = value => value.replace(/^(go|open):/, '')
function matches(choice, word) {
  if (!word) return false
  if (exact) return choice === word || bare(choice) === bare(word)
  // 带前缀就按目标编号比；不带前缀按子串比（way / place / 实体的 id 也查得到）
  return word.includes(':') ? bare(choice) === bare(word) : choice.includes(word) || bare(choice) === word
}

const ids = listStarts(process.cwd())
const entries = []
const unreadable = []
for (const id of ids) {
  try { entries.push({ id, row: readStart(process.cwd(), id) }) }
  catch (error) { unreadable.push({ id, error: error.message }) }
}
const registeredSteps = entries.reduce((sum, { row }) => sum + row.actions.length, 0)

function proofReferences(word) {
  let table
  try { table = JSON.parse(readFileSync('records/branch-proofs.json', 'utf8')) } catch { return { scanned: 0, hits: [] } }
  const hits = []
  for (const [branch, row] of Object.entries(table)) {
    for (const field of ['startId', 'proofId']) {
      const value = row?.[field]
      if (typeof value !== 'string') continue
      const hit = exact ? value === bare(word) : (value.includes(word) || bare(value) === bare(word))
      if (hit) hits.push({ branch, field, value })
    }
  }
  return { scanned: Object.keys(table).length, hits }
}

if (ref) {
  const hits = []
  for (const { id, row } of entries) {
    row.actions.forEach((action, index) => {
      if (matches(action.choice, ref)) hits.push({ id, author: row.author, step: index + 1, choice: action.choice })
    })
  }
  const byAuthor = new Map()
  for (const hit of hits) {
    if (!byAuthor.has(hit.author)) byAuthor.set(hit.author, [])
    byAuthor.get(hit.author).push(hit)
  }
  const proofs = proofReferences(ref)
  const distinctStarts = new Set(hits.map(hit => hit.id)).size
  const lines = []
  lines.push(snapshotLine(snapshot()))
  lines.push('按 ' + JSON.stringify(ref) + ' 查引用 · 匹配方式：' + (exact ? '完全相等' : (ref.includes(':') ? '目标编号相等' : '子串')))
  lines.push('分母：读得出来 ' + entries.length + ' 个起点 / ' + registeredSteps + ' 步；读不出来 ' + unreadable.length + ' 个（单列，不计入命中）')
  if (!hits.length) lines.push('起点 actions 命中 0 条')
  else {
    // 命中「步数」不等于「会被影响的起点数」：一个起点在同一个 id 上来回走二十次，
    // 它仍然只是那一条起点（a3 报的：way_bank_path_camp 命中 52 条，实际涉及 50+ 条里的少数几条）。
    lines.push('起点 actions 命中 ' + hits.length + ' 步，分布在 ' + byAuthor.size + ' 个作者；' +
      '按起点去重是 ' + distinctStarts + ' 条起点（改动只会断这 ' + distinctStarts + ' 条，不是 ' + hits.length + ' 处）')
    lines.push('分作者（括号里是该作者被命中的起点条数）：')
    for (const [author, list] of [...byAuthor.entries()].sort((a, b) => b[1].length - a[1].length)) {
      const distinct = new Set(list.map(hit => hit.id)).size
      lines.push('  ' + author + ' × ' + list.length + ' 步（' + distinct + ' 条起点）')
      for (const hit of list.slice(0, 12)) lines.push('    ' + hit.id + ' · 第 ' + hit.step + ' 步 · ' + hit.choice)
      if (list.length > 12) lines.push('    …余 ' + (list.length - 12) + ' 步')
    }
  }
  lines.push('另查 records/branch-proofs.json（' + proofs.scanned + ' 条支线的 startId / proofId）：命中 ' + proofs.hits.length + ' 条')
  for (const hit of proofs.hits) lines.push('    ' + hit.branch + ' · ' + hit.field + ' = ' + hit.value)
  for (const row of unreadable) lines.push('读不出来：' + row.id + ' · ' + row.error)
  if (wantJson) console.log(JSON.stringify({ ref, exact, files: entries.length, registeredSteps, unreadable, hits, proofs }))
  else console.log(lines.join('\n'))
  process.exitCode = 0
} else if (surface) {
  // 「我这片对外提供了什么，其中哪些真的有人用」——a16 提的反向用法：
  // --ref 问「我要改的 id 会断谁」，--surface 问「我这片能不能随便改」。
  const partDir = join(process.cwd(), 'content/parts')
  let files = []
  try { files = readdirSync(partDir).filter(name => name.endsWith('.json')) } catch { files = [] }
  const mine = []
  let myParts = 0
  const fieldOf = new Map()
  const push = (id, field, file) => { if (typeof id !== 'string' || !id) return; mine.push(id); fieldOf.set(id, field + ' · ' + file) }
  for (const name of files) {
    let part
    try { part = JSON.parse(readFileSync(join(partDir, name), 'utf8')) } catch { continue }
    if (part?.owner !== surface) continue
    myParts++
    for (const place of part.places ?? []) push(place.id, 'places', name)
    for (const way of part.ways ?? []) if (way?.id) push(way.id, 'ways', name)
    for (const entity of part.entities ?? []) push(entity.id, 'entities', name)
    for (const menu of part.menus ?? []) push(menu.id, 'menus', name)
    for (const block of part.blocks ?? []) push(block.id, 'blocks', name)
  }
  const ids = [...new Set(mine)]
  const used = new Map()
  for (const { id, row } of entries) {
    if (row.author === surface) continue
    for (const action of row.actions) {
      for (const exposed of ids) {
        if (!matches(action.choice, exposed)) continue
        if (!used.has(exposed)) used.set(exposed, new Set())
        used.get(exposed).add(row.author + '/' + id)
      }
    }
  }
  const lines = []
  lines.push(snapshotLine(snapshot()))
  lines.push('--surface ' + surface + '：本片对外声明 ' + ids.length + ' 个 id（places / ways / entities / menus / blocks，去重）；我名下分件 ' + myParts + ' 个（全书 ' + files.length + ' 个）')
  lines.push('被别人（author ≠ ' + surface + '）的起点引用：' + used.size + ' 个 id')
  for (const [exposed, who] of [...used.entries()].sort((a, b) => b[1].size - a[1].size)) {
    lines.push('  ' + exposed + '（' + fieldOf.get(exposed) + '）← ' + [...who].sort().join('、'))
  }
  if (!used.size) lines.push('（0 个 → 本片对外没有合同：改自己这些 id 不会断任何别人的起点。这只说明①，不等于②——')
  if (!used.size) lines.push('  你自己的起点引用了别人的 id 时，别人改动仍然会断你，那要看 --ref。）')
  if (wantJson) console.log(JSON.stringify({ surface, exposed: ids, used: Object.fromEntries([...used].map(([k, v]) => [k, [...v]])) }))
  else console.log(lines.join('\n'))
  process.exitCode = 0
} else if (rebuild) {
  const engine = createApi()
  const api = gameApi(process.cwd(), async request => engine.respond(request))
  let attemptedSteps = 0
  let passed = 0
  const failures = new Map()
  for (const { id, row } of entries) {
    try {
      // walk 遇到「选项已不可选 / 已不能指定结果 / actualOutcome 变了」会抛 StartError，
      // 消息里带「第 N / M 步」和当时的选项清单。
      const opening = await openPosition(api, row.seed)
      const result = await walk(api, opening, row.actions, id)
      attemptedSteps += result.actions.length
      passed++
    } catch (error) {
      const message = error?.message ?? String(error)
      const stepMatch = /第 (\d+) \/ (\d+) 步/.exec(message)
      const step = stepMatch ? Number(stepMatch[1]) : row.actions.length
      attemptedSteps += step
      const causeMatch = /步：(.*?)。当时选项/.exec(message)
      const choice = row.actions[step - 1]?.choice ?? '(未知)'
      const detail = causeMatch ? causeMatch[1] : message
      const key = choice + '   ← ' + detail
      if (!failures.has(key)) failures.set(key, [])
      failures.get(key).push({ id, author: row.author, step, total: row.actions.length })
    }
  }
  const total = [...failures.values()].reduce((n, list) => n + list.length, 0)
  const lines = []
  lines.push(snapshotLine(snapshot()))
  lines.push('全库起点重放（openPosition + walk 严格模式：校验 visible / disabled / outcomes / actualOutcome）')
  lines.push('分母：读得出来 ' + entries.length + ' 个起点 / 登记 ' + registeredSteps + ' 步；实际尝试 ' + attemptedSteps + ' 步（断点处早停，所以 ≤ 登记步数）')
  lines.push('通过 ' + passed + ' 条 · 失败 ' + total + ' 条 · 读不出来 ' + unreadable.length + ' 条')
  if (failures.size) {
    lines.push('失败分成 ' + failures.size + ' 组（键是 choice + 错误文字：同一个 choice 只说明是同一处尝试，错误文字不同就不是同一因）：')
    for (const [key, list] of [...failures.entries()].sort((a, b) => b[1].length - a[1].length)) {
      lines.push('  ' + key + '  × ' + list.length)
      for (const row of list) lines.push('    ' + row.id + '（' + row.author + '）· 第 ' + row.step + '/' + row.total + ' 步')
    }
  }
  for (const row of unreadable) lines.push('读不出来（单列）：' + row.id + ' · ' + row.error)
  if (wantJson) console.log(JSON.stringify({ files: entries.length, registeredSteps, attemptedSteps, passed, failures: [...failures.entries()], unreadable }))
  else console.log(lines.join('\n'))
  process.exitCode = 0
} else {
  console.log('用法：')
  console.log('  node records/audits/ref-sweep.mjs --ref <choice 或 id> [--exact]   改共用结构前：查谁引用了它')
  console.log('  node records/audits/ref-sweep.mjs --rebuild                        改完以后：全库起点重放，按断点分组')

  console.log('  node records/audits/ref-sweep.mjs --surface <作者>                  我这片对外声明了哪些 id、哪些被别人用')
  console.log('  --ref 另查 records/branch-proofs.json 的 startId / proofId。--exact 只认完全相等。')
  console.log('  三支都打印快照抬头与分母；加 --json 输出结构化结果。')
  process.exitCode = 0
}
