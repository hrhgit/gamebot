/*
 * 重放我自己名下的全部登记起点（a9 那条：按 author 过滤，不按文件名）。
 * 刻意不做三件事：不读 actions 里的 expect（那是作者的预期，不是走不走得通）、
 * 不只按文件名筛（别人往我的起点里加东西也要发现）、不把 N=0 当通过（报「未跑」）。
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { openGame } from './kit/index.mjs'
import { writeSync } from 'node:fs'

// a9 ①：失败时也要有一句总结——否则读者看到的是「这一行没出现」，而不是「他失败了」。
// 用 exit 事件保证任何退出路径（含 assert 抛出的未捕获异常）都打这一句。
process.on('exit', code => { if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
// 兜底之外的兜底：exit 事件在未捕获异常时会跑（实测三条路都跑），但如果哪天默认行为变了，uncaughtException 是更早的一站。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 置失败 + 退出。否则崩溃会变成 exit 0。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 退出。
// 而栈要用 fs.writeSync 同步写——console.error 后紧跟 process.exit 会把缓冲丢掉（实测）。
process.on('uncaughtException', error => {
  // a9 ⑦：两句话合成一次写入——stderr 和 stdout 是两条流，各自的顺序有保证、它们之间的顺序没有。
  // 一次 writeSync 内部不会被打断，所以读者看到的顺序就是这里写的顺序。
  try {
    const stack = error && error.stack ? String(error.stack) : String(error)
    // a21 ③：栈是线索，位置是现状——把第一处 at …:行:列 单独拎出来放在最前。
    const where = (stack.match(/\(?([^()\s]+:\d+:\d+)\)?/) ?? [])[1]
    writeSync(2, '✗ 抛错位置：' + (where ?? '（栈里取不到行号）') + '\n'
      + stack + '\n'
      + '✗ 上面这一处抛错之后的节全部没有执行——不是它们通过了，是这一支在抛错处就结束了。\n')
  } catch {}
  process.exitCode = 1  // 让进程自然退出：没有「早退」这个状态
})


// 自锚：写在开头（截断砍的是尾部）。它自己盯着自己——余量涨到最小节那么大时报出建议值，不用人调。
// 【职责只有一条】护「本检查文件自己」的行数形状：低于下限 = 被截断；余量 >= 最小节 = 阈值过期。
// 【它不护内容文件】分件被截断的闸是引擎载入那一刻的 JSON.parse。2026-12-02 抽验：把 a3-bank.json
// 截掉 30% -> 先响的是「公开接口拒绝 new · 不是合法 JSON」，我这 15 支自锚一支都没响。
{
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = source.split('\n')
  const own = rows.length
  const floor = 252
  // 最小的一节有多少行（按 // 一、二、三… 分节标题的间距自己算）
  const marks = []
  rows.forEach((row, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(row.trim())) marks.push(i) })
  const gaps = marks.slice(1).map((row, i) => row - marks[i])
  // a11：标题紧挨标题的是排版，不是节——只算「真的有正文」的那一段（间隙 ≥ 3 行）
  const real = gaps.filter(n => n >= 3)
  // 没有分节标题的检查：退化成「最小的一段」（连续 ≥3 行的非空行），同样留一格；不可砍的碎行不计
  const runs = []
  let run = 0
  for (const row of rows) { if (row.trim() === '') { if (run) runs.push(run); run = 0 } else run++ }
  if (run) runs.push(run)
  const usable = runs.filter(n => n >= 3)
  const unit = real.length ? Math.min(...real) : (usable.length ? Math.min(...usable) : 0)
  const minGap = unit
  // a18：行数 < 下限有两种真因（真截断 / 下限被调高），按差得多少分开说。
  if (own < floor) {
    const shortfall = floor - own
    const why = (minGap > 0 && shortfall <= minGap)
      ? '更可能是下限过期（差得比最小的一节还少）——把下限调到 ' + own + ' 附近'
      : '文件可能被截断（差得超过最小的一节）——先恢复内容，再谈下限'
    throw new Error('自锚：本文件只剩 ' + own + ' 行（下限 ' + floor + '）——' + why)
  }
  const margin = own - floor
  if (minGap && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + '。说明文件比阈值长了 ' + margin + ' 行以上，而判据要求余量小于 ' + minGap + '。')
    console.error('  解一（默认）：把下限提到 ' + (own - minGap + 1) + ' 行；')
    console.error('  解二：若刚删过一节、或本次就是要缩短文件，那下限保持不动，但必须写明「为什么余量可以 ≥ 最小节」。')
    throw new Error('自锚失效')  // 抛而不早退：stdout 不会丢，且这一支真的停住
  }
}


const AUTHOR = 'a3'
const api = await openGame()
const all = readdirSync('records/starts').filter(name => name.endsWith('.json'))
const mine = all.filter(name => {
  try { return JSON.parse(readFileSync('records/starts/' + name, 'utf8')).author === AUTHOR } catch (error) {
    // a11：catch 不能把「另一个错误」当成功收下。这里如果 JSON 坏了，把它吞成 false，
    // 那条起点就从 mine 里静默消失——「少了一条」和「那条不属于我」在输出上一样。
    // 所以只吞「文件读不到」，其余原样抛出。
    if (error.code !== 'ENOENT') throw error
    return false
  }
})

assert.ok(mine.length > 0, `未跑：records/starts 里没有一条 author=${AUTHOR} 的起点`)

const broken = []
let steps = 0
for (const name of mine) {
  const id = name.slice(0, -5)
  const entry = JSON.parse(readFileSync('records/starts/' + name, 'utf8'))
  let position
  try {
    const opening = await api.opening(entry.seed ?? 1)
    position = { state: opening.state, menu: await api.choices(opening.state) }
  } catch (error) {
    // 载入坏了（共用文件/载入期）不许被吞成「这条起点断了」——那是环境问题，原样抛出。
    if (/载入|不是合法 JSON|编号重复|须填写一个操作/.test(error.message)) throw error
    broken.push(`${id} · 开局失败：${error.message}`)
    continue
  }
  for (const [index, action] of (entry.actions ?? []).entries()) {
    const want = typeof action === 'string' ? action : action.choice
    const outcome = typeof action === 'string' ? undefined : action.actualOutcome ?? action.outcome
    const option = position.menu.choices.find(row => row.id === want)
    if (!option || option.disabled) {
      broken.push(`${id} 第 ${index + 1} 步：选项 ${want} 已不可选（当时有：${position.menu.choices.map(row => row.id).join('、')}）`)
      break
    }
    if (outcome !== undefined && option.outcomes && !option.outcomes.some(row => row.id === outcome)) {
      broken.push(`${id} 第 ${index + 1} 步：选项 ${want} 已不能指定 ${outcome}`)
      break
    }
    const answer = await api.choose(position.state, option, outcome)
    if (answer.error) {
      broken.push(`${id} 第 ${index + 1} 步：拒绝 ${want} · ${answer.error}`)
      break
    }
    steps++
    position = { state: answer.state, menu: await api.choices(answer.state) }
  }
}

// a14 的定版：`proofId` 要钉成常量单独立一条断言——不是我自填的开关，是提交记录里写死的值。
// 这 14 条是「末步直接写收场、由不成立变成立」的起点；其余 9 条（6 入口型 + 3 过程型）不能当 proofId。
const PROOF_CAPABLE = [
  'door-kept', 'door-open', 'lake-ring-left', 'lake-ring-taken', 'name-left', 'name-rests',
  'name-taken', 'peer-delay', 'peer-kept', 'peer-quiet', 'peer-sold', 'well-sealed',
  'well-water', 'woman-proof'
]
assert.equal(PROOF_CAPABLE.length, 14, '可当 proofId 的起点应是 14 条（常量写死，不靠内容算）')
const proofCapable = new Set(PROOF_CAPABLE)
// a18：PROOF_CAPABLE 是「合格全集」（14 条），COMMITTED_PROOF 才是「我真交过的」。两个概念必须分开。
const COMMITTED_PROOF = {
  'b3': 'well-water', 'b5': 'door-open', 'b8': 'lake-ring-taken',
  'b10': 'name-rests', 'b27': 'peer-kept'
}
assert.equal(Object.keys(COMMITTED_PROOF).length, 5, '我提交过的支线应是 5 条（常量写死）')

for (const id of PROOF_CAPABLE) {
  assert.ok(mine.some(name => name.slice(0, -5) === id), `常量里的 ${id} 必须真的还在 records/starts 里`)
}
for (const name of mine) {
  const id = name.slice(0, -5)
  const why = JSON.parse(readFileSync('records/starts/' + name, 'utf8')).why ?? ''
  if (proofCapable.has(id)) assert.ok(why.includes('证明型'), `${id} 在常量里，why 就必须标「证明型」`)
  else assert.ok(!why.includes('证明型'), `${id} 不在常量里，why 不该标「证明型」（否则两边打架）`)
}
// a25 的做法再走一步：常量不是孤证，它和正式记录对账。
// records/branch-proofs.json 是 maintainer 从正式通过记录导出的；索引里凡是提到我名下块的条目，
// 它的 proofId 必须在 PROOF_CAPABLE 里，startId 必须真的存在——两源对不上就红。
// a9 ①：索引 closures 是「冻结的末步证据」；②：索引值是 closures[].id 不是 fact。
// 两个映射都从内容里算（不手填）：块 → 声明的 closures（id 与 fact），起点 → 它末步写的收场 fact。
const blockClosures = {}
// 扫我名下全部分件（不手列清单——上一版漏了 a3-name，b10 就被判成「块没声明过 girl_rests」）
const myPartFiles = readdirSync('content/parts').filter(file => file.startsWith('a3-'))
for (const file of myPartFiles) {
  const part = JSON.parse(readFileSync('content/parts/' + file, 'utf8'))
  for (const block of part.blocks ?? []) {
    if (block.closures?.length) blockClosures[block.id] = block.closures.map(c => ({ id: c.fact ?? c.id, fact: c.fact ?? c.id }))
  }
}
// proofId（起点）→ 它末步写的收场 fact。要读选项定义的两条路径：顶层 changes 与 outcomes.<tier>.changes。
const optionWrites = {}
for (const file of myPartFiles) {
  const part = JSON.parse(readFileSync('content/parts/' + file, 'utf8'))
  const visit = node => {
    if (Array.isArray(node)) return node.forEach(visit)
    if (!node || typeof node !== 'object') return
    if (typeof node.id === 'string' && (Array.isArray(node.changes) || node.outcomes)) {
      const written = (node.changes ?? []).filter(row => row.now).map(row => row.now)
      for (const tier of Object.values(node.outcomes ?? {})) for (const row of tier.changes ?? []) if (row.now) written.push(row.now)
      optionWrites[node.id] = [...new Set(written)]   // 去重：descend 的多个档都写 well_water_back
    }
    for (const value of Object.values(node)) if (value && typeof value === 'object') visit(value)
  }
  visit({ menus: part.menus })
}
const closureFacts = new Set(Object.values(blockClosures).flat().map(c => c.fact))
const proofIdToFact = {}
const proofIdWrites = {}
for (const name of mine) {
  const id = name.slice(0, -5)
  const entry = JSON.parse(readFileSync('records/starts/' + name, 'utf8'))
  const acts = (entry.actions ?? [])
  const last = acts[acts.length - 1]
  const lastId = typeof last === 'string' ? last : last?.choice
  const written = (optionWrites[lastId] ?? []).filter(f => closureFacts.has(f))
  proofIdWrites[id] = written
}
const myBranches = ['branch:well', 'branch:door', 'branch:lake', 'branch:name', 'branch:ledger']
const index = JSON.parse(readFileSync('records/branch-proofs.json', 'utf8'))
// a18 的教训再进一步：我记着的「提交过的 b」和索引记着的必须是同一批。
// 常量里我写的是 PROOF_CAPABLE（合格全集 14 条），而 COMMITTED_PROOF 才是「我真交过的 5 条」。
// 两个概念分开：合格 ≠ 承诺；否则下次交支线我会从 14 条里随手挑一条。
for (const [branchId, entry] of Object.entries(index)) {
  if (!myBranches.includes(entry.blockId)) continue
  assert.ok(COMMITTED_PROOF[branchId], `${branchId} 在索引里，但我的 COMMITTED_PROOF 没记它`)
  assert.equal(COMMITTED_PROOF[branchId], entry.proofId,
    `${branchId} 我记着的是 ${COMMITTED_PROOF[branchId]}，索引记着的是 ${entry.proofId}——两边对不上`)
}
for (const [branchId, proofId] of Object.entries(COMMITTED_PROOF)) {
  assert.ok(index[branchId], `我记着 ${branchId} 提交过，但索引里没有它`)
  assert.equal(index[branchId].proofId, proofId, `${branchId} 的两个来源（我的常量 / 索引）必须一致`)
  assert.ok(Array.isArray(index[branchId].closures) && index[branchId].closures.length,
    `${branchId} 的索引条目该带 closures（maintainer 冻结的末步证据）`)
  // a9 ①：索引 closures 是「冻结的末步证据」——只包含钉住那条证明写的收场，不是块的全部收场。
  // a9 ②：索引里的值是 closures[].id，不是 fact——要对账先做 id → fact 映射。
  // COMMITTED_PROOF 的键是 b 编号（b3/b5/…），而 blockClosures 的键是块编号——中间要过索引里的 blockId。
  const declared = (blockClosures[index[branchId].blockId] ?? []).map(c => c.id)
  for (const frozen of index[branchId].closures) {
    assert.ok(declared.includes(frozen),
      `${branchId} 的索引冻结了 ${frozen}，但块没声明过它（索引 closures 必须是块 closures 的子集）`)
    // 子集关系的另一半：钉住那条证明写的收场必须在冻结集合里
  }
  // ① 包含：钉住那条证明（proofId 指向的起点）末步直接写的收场，必须在冻结集合里。
  const written = proofIdWrites[index[branchId].proofId] ?? []
  assert.ok(written.length, `${branchId} 的 proofId（${index[branchId].proofId}）末步没直接写任何收场——它不合格`)
  assert.ok(index[branchId].closures.some(frozen => written.includes(frozen)),
    `${branchId} 的冻结集合 ${JSON.stringify(index[branchId].closures)} 与末步直接写的 ${JSON.stringify(written)} 没有重合`)
  // ③ 重合（a12 的负控：同块有两个收场时，「在声明里」抓不到「错成另一个」）——
  // 上面那条 some() 正是它：只要求「至少一个是末步真写的」，而不是「在登记表里就行」。
}
// a17 报的静默通道：索引里 closures 全为 null 时判据会「跳过」。缺证据不等于没错，要报「缺失 N 条」。
const missingFrozen = Object.entries(index).filter(([, entry]) => !Array.isArray(entry.closures) || !entry.closures.length)
assert.equal(missingFrozen.length, 0,
  `索引里有 ${missingFrozen.length} 条缺冻结收场证据（${missingFrozen.map(([b]) => b).join('、')}）——缺证据不等于没错`)
for (const [branchId, entry] of Object.entries(index)) {
  if (!myBranches.includes(entry.blockId)) continue
  assert.ok(proofCapable.has(entry.proofId),
    `${branchId} 的正式 proofId（${entry.proofId}）不在 PROOF_CAPABLE 里——内容改了让类别降级，而索引记的是旧的` )
  assert.ok(mine.some(name => name.slice(0, -5) === entry.startId),
    `${branchId} 的 startId（${entry.startId}）在 records/starts 里找不到`)
}
assert.deepEqual(broken, [], '这些起点走不通：\n' + broken.join('\n'))
// a1 的第 ④ 种版本指纹：只 hash 文件名 + actions，不含 why/expect——那两个字段改了不影响走不走得通，
// 层次（a9 提的）：这是**对象层的 actions 序列**，不是文件字节。同一个文件三个层各有各的哈希——
//   well-sealed.json  文件字节 1f8c975f5414 / JSON.stringify 2c5c079c060f / 只 actions 540e55d73bda
// 所以两个人报数前要说是哪一层，否则「数不同」会被读成「版本不同」。
// 算进去的话改一句说明就会红，那正是「假阳性消耗最认真的人」。
// 它的用途：「我手上这份是不是你报的那份」——两边对不上就是版本不同，对得上而结果不同就是世界不同。
// 把哈希换成 maintainer 那层，让它能和「起点重放的报告」直接对账——原来我这层只 hash actions，不可对账。
// maintainer 的定义：JSON.stringify(JSON.parse(raw)) 后的 SHA-256 前 12 位。
// a9/a21：三层各有各的用途，不是风格问题。这里同时报两枚，各管一件事：
//   对象层（含 why/seed）→ 与「起点重放的报告」对账（同一层、同一范围才能对）
//   只 actions            → 判「走法变没变」（why 改了不该红——那是假阳性消耗最认真的人）
// a25：检查方的指纹和报告方的指纹本来就该不同，别拿不同层的互相对。
const readStart = name => JSON.parse(readFileSync('records/starts/' + name, 'utf8'))
const objectId = name => createHash('sha256').update(JSON.stringify(readStart(name))).digest('hex').slice(0, 12)
const actionsId = name => createHash('sha256').update(JSON.stringify(readStart(name).actions ?? [])).digest('hex').slice(0, 12)
const fingerprint = (() => {
  const hash = createHash('sha256')
  for (const name of [...mine].sort()) hash.update(name + ':' + objectId(name) + ';')
  return hash.digest('hex').slice(0, 12)
})()
if (broken.length === 0) console.log(`我的登记起点全部走得通：走了 ${mine.length} 条起点（全库 ${all.length} 条）/${steps} 步 · 起点对象指纹 ${fingerprint}（maintainer 那层：JSON.stringify(JSON.parse(raw)) 的 sha256 前 12 位）。`)
// 逐条列出，方便和「起点重放的报告」里那条指纹直接对账（那边报哪条，这里就查哪条）。
console.log('· 逐条（对象层/actions 层）：' + [...mine].sort().map(name => name.slice(0, -5) + '=' + objectId(name) + '/' + actionsId(name)).join(' '))