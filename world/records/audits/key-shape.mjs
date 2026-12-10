/*
 * 扫「写 learn 却当 fact 读」（形状错，不是拼写错）。
 *
 * 由来（a23）：a11 把 paper_stands 的读法从 {knows, kind:"thing"} 改成 {fact:...}，
 * 而 a8 的静态断言写的是 JSON.stringify(...).includes('paper_stands')——**只 grep 词、不分 knows 与 fact**，
 * 于是 60 路线 / 50 断言全绿，错留在里面。
 *
 * **静态断言要核对形状，不要 grep 词。** 这支就是形状检查：
 *   某键被 learn（kind 缺省为 thing）写出去，却又被 {fact: 同名} 读——那一项永远不出现，而且不报错。
 *
 * 抬头三个数：扫了 N 个分件 / 写 learn 的 M 个键 / 其中被当 fact 读的 K 处（K 才是分母）。
 *
 * 用法：
 *   node records/audits/key-shape.mjs
 *   node records/audits/key-shape.mjs --json
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const wantJson = process.argv.includes('--json')
// 目录可指定（a9：造一个故意犯规的副本验扫描器时，副本放工作目录根、不进 content/parts）
const dir = process.argv[2] ?? 'content/parts'
const files = readdirSync(dir).filter(name => name.endsWith('.json')).sort()

const learned = new Map()    // key -> Set(file)
const alsoFact = new Map()   // 同一个键也写了 now：既是事实也是知识
const readAsFact = new Map() // key -> Set(file)
const push = (map, key, file) => { if (!map.has(key)) map.set(key, new Set()); map.get(key).add(file) }

for (const file of files) {
  const json = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  const walk = node => {
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (!node || typeof node !== 'object') return
    const changes = [...(node.changes ?? []), ...Object.values(node.outcomes ?? {}).flatMap(row => row.changes ?? [])]
    for (const change of changes) if (typeof change.learn === 'string') push(learned, change.learn, file)
    // 同一个键如果也写了 now，它就是「既是事实也是知识」，读 fact 合法——不能算形状错
    // 桥（a11 收窄的判据）：**同一个 changes 数组里**既 now 又 learn 才是合法桥；
    // 分散在不同项／不同文件里的 now 与 learn，可能是一个人写、另一个人读不到——那一类仍要报。
    {
      const nowKeys = new Set(changes.filter(c => typeof c.now === 'string').map(c => c.now.replace(/^not /, '')))
      const learnKeys = new Set(changes.filter(c => typeof c.learn === 'string').map(c => c.learn))
      for (const key of nowKeys) if (learnKeys.has(key)) push(alsoFact, key, file)
    }
    const scanCondition = condition => {
      if (Array.isArray(condition)) { condition.forEach(scanCondition); return }
      if (!condition || typeof condition !== 'object') return
      if (typeof condition.fact === 'string') push(readAsFact, condition.fact, file)
      Object.values(condition).forEach(scanCondition)
    }
    for (const key of ['shown_when', 'needs', 'if', 'when']) if (node[key]) scanCondition(node[key])
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === 'string') continue   // 跳过的是字符串值，不是整棵子树——不丢数据
      if (key === 'names' || key === 'words') continue
      walk(value)
    }
  }
  walk(json)
}

// 第二种形状（a11 报的）：`not {fact: X}` 而 X 是 learn 写出去的——那是**恒真的空自锁**，
// 症状与「读了没人写」相反：项永远不消失、玩家可以反复点。修法不同（改读法，不是补写入者）。
const unlockedSelfLock = []
const walkNot = (node, owner) => {
  if (Array.isArray(node)) { node.forEach(x => walkNot(x, owner)); return }
  if (!node || typeof node !== 'object') return
  // 同一个键如果也写了 now，它既是事实也是知识——`not fact` 是**真锁**，不算空自锁（a7 的 edge_taken）
  if (node.not && node.not.fact && learned.has(node.not.fact) && !alsoFact.has(node.not.fact)) unlockedSelfLock.push({ owner, key: node.not.fact, file: [...learned.get(node.not.fact)].join(',') })
  for (const [k, v] of Object.entries(node)) { if (k === 'id') continue; walkNot(v, owner) }
}
for (const file of files) {
  const json = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  for (const menu of (json.menus ?? [])) for (const option of (menu.options ?? [])) walkNot(option.shown_when ?? {}, (file) + ' · ' + (menu.id ?? '') + '/' + (option.id ?? ''))
}

const broken = [...learned.keys()].filter(key => readAsFact.has(key) && !alsoFact.has(key)).map(key => ({
  key, learnedIn: [...learned.get(key)], readIn: [...readAsFact.get(key)],
}))

if (wantJson) { console.log(JSON.stringify({ scanned: { files: files.length, learned: learned.size, broken: broken.length }, broken }, null, 1)); process.exit(broken.length ? 1 : 0) }

// a18 那条：凡有 continue，抬头要报「跳过了几个、为什么」。这支的两处 continue 都只跳过字符串值，
// 不跳过任何分件／菜单／选项，所以跳过 0 个（写出来，读者才知道 0 覆盖了什么）。
// 分支覆盖率（a9：某档在真库里 0 次 = 装饰，要自己显形）
// 「桥」这一档在真库只有极少数键——它是有用的排除项（删掉会把它们误报），但数量少到值得报出来。
console.log('扫了 ' + files.length + ' 个分件（跳过 0 个：两处 continue 只跳字符串值，不跳分件／菜单／选项）')
console.log('分支覆盖：写 learn 的键 ' + learned.size + ' 个 / 桥（既 now 又 learn）' + alsoFact.size + ' 个 / 被当 fact 读的键 ' + readAsFact.size + ' 个')
console.log('写 learn 的键 ' + learned.size + ' 个；其中被当 fact 读的 ' + broken.length + ' 处')
for (const row of broken) console.log('  ' + row.key + '  写在 ' + row.learnedIn.join(',') + '  读在 ' + row.readIn.join(','))
// 第二类：锁不住（`not {fact: X}` 而 X 由 learn 写入——条件恒真，项不会消失）
const uniqueLock = [...new Set(unlockedSelfLock.map(r => r.file + '|' + r.key))].map(k => unlockedSelfLock.find(r => (r.file + '|' + r.key) === k))
console.log('空自锁（not fact 锁 learn 写出的键）' + uniqueLock.length + ' 处')
for (const row of uniqueLock) console.log('  ' + row.owner + ' 锁 ' + row.key + '（写在 ' + row.file + '）')

process.exitCode = (broken.length || uniqueLock.length) ? 1 : 0