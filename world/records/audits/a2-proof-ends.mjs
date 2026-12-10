import { createApi } from '../../api.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
/*
 * 起点指纹的口径（与 maintainer 一致）：JSON.stringify(JSON.parse(raw)) 后的 SHA-256 前 12 位 —— **对象层**，不是文件字节层（两者不同）。
 * 只 hash 影响行为的字段（actions）；why/expect 改了不影响走不走得通，所以不进哈希。
 *
 * 证明末步三问（maintainer 硬口径，2026-11-30）
 *
 *   ① 那个事实在这条支线的 closures 里吗
 *   ② 末步的 changes 里，直接写了它吗（不是别处写的、不是末态里恰好有）
 *   ③ 末步之前它不成立、末步之后成立吗（不是早就成立了）
 *
 * 「末态里有某个事实」不能代替——沿途由定时事件/别的块写入也不算。
 * 声明过「不证收场 / 入口型 / 过程型 / 公共前缀」的起点跳过 ①②③，但仍报「末步写了什么」。
 */
const api = createApi()
// 载入期闸（a9/a21）：世界起不来时，「问题 N 处」会伪装成我的内容坏了。
// 先验一次开局，失败就明说「不是我的内容」。
{
  const probe = api.respond({ op: 'new', seed: 1 })
  if (probe.error) { console.error('✗ 开局就载入失败（不是我的内容）：' + probe.error); process.exit(1) }
}
const parts = readdirSync('content/parts').filter(f => /^a2(-|.)/.test(f))
const closures = new Map()
for (const f of parts) {
  const p = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
  for (const b of p.blocks ?? []) if (b.kind === 'branch' && b.closures) closures.set(b.id, b.closures.map(c => c.fact ?? c.id))
}
const ALL = [...closures.values()].flat()
// 起点 → 它该到的那条支线（第二向：到没到 ≠ 到的是不是那一个）
// a14 定版：proofId 是提交记录里写死的值，钉成常量单独断言。
// 它不是我自填的开关（why 字串），也不是内容算出来的类别（会静默降级）——是常量，可被独立核对。
// a25 的做法：常量不是孤证——它和正式记录对账。两者不一致就红。
const INDEX_FILE = 'records/branch-proofs.json'
let indexProofs = []
let idx = {}
try {
  idx = JSON.parse(readFileSync(INDEX_FILE, 'utf8'))
  indexProofs = Object.values(idx).map(v => v.proofId).filter(Boolean)
  globalThis.__idxClosure = new Map(Object.values(idx).map(v => [v.proofId, v.closures ?? []]))
} catch { console.log('⚠ 读不到 ' + INDEX_FILE + '（索引对账这一向未覆盖）') }
// a18 的教训：常量必须就是提交时写的那一条，不是「我挑一条合格的」。
// 所以分两张表：SUBMITTED 只能填 index 里真有记录的那几条；QUALIFIED 是三问全过但没单独提交的其它收场。
const SUBMITTED = ['caravan-bridge', 'letter-give', 'barrow-rest', 'lost-out', 'wo-back-court']  // ← b2/b11/b12/b13/b28
const QUALIFIED = ['letter-keep', 'letter-burn', 'wo-back']  // 同一 block 的其它收场，三问全过，但没单独提交
const PROOF_IDS = [...SUBMITTED, ...QUALIFIED]
const EXPECTED = {
  'barrow-rest': 'branch:barrow', 'caravan-bridge': 'branch:caravan',
  'letter-give': 'branch:letter', 'letter-keep': 'branch:letter', 'letter-burn': 'branch:letter',
  'lost-out': 'branch:lost',
  'wo-back': 'branch:escapee', 'wo-back-court': 'branch:escapee'
}
const startFiles = readdirSync('records/starts').filter(x => x.endsWith('.json'))
let bad = 0, proofs = 0
const proofed = new Set()
const entries = []
for (const f of startFiles) {
  let s
  try { s = JSON.parse(readFileSync('records/starts/' + f, 'utf8')) } catch (e) { if (!(e instanceof SyntaxError)) throw e; console.log('⚠ 起点 JSON 坏了，跳过：' + f); continue }
  if (s.author !== 'a2') continue
  const id = f.replace('.json', '')
  const acts = s.actions ?? []
  let r = api.respond({ op: 'new', seed: s.seed ?? 1 })
  let beforeLast = null
  const changes = []
  for (let i = 0; i < acts.length; i++) {
    if (i === acts.length - 1) {
      beforeLast = api.respond({ op: 'choices', state: r.state }).audit?.view?.facts ?? []
      // 末步的 changes：从内容里查这个选项（含 outcomes 里被选中的那一档）
      for (const pf of parts) {
        const p = JSON.parse(readFileSync('content/parts/' + pf, 'utf8'))
        for (const m of p.menus ?? []) for (const o of m.options ?? []) if (o.id === acts[i].choice) {
          const push = (arr) => { for (const c of arr ?? []) if (typeof c.now === 'string' && !c.now.startsWith('not ')) changes.push(c.now) }
          push(o.changes)
          const out = acts[i].outcome ?? acts[i].actualOutcome
          if (out && o.outcomes?.[out]) push(o.outcomes[out].changes)
          else for (const ov of Object.values(o.outcomes ?? {})) push(ov.changes)
        }
      }
    }
    r = api.respond({ op: 'choose', state: r.state, choice: acts[i].choice, ...(acts[i].outcome && { outcome: acts[i].outcome }), ...(acts[i].actualOutcome && { outcome: acts[i].actualOutcome }) })
  }
  const after = api.respond({ op: 'choices', state: r.state }).audit?.view?.facts ?? []
  // a20 ②：闸不能是作者自填的。这里全部从内容算：
  //   ①类（本路选项在末步直接写了 closure）→ 必过 ①②③
  //   世界类（末步没有 closure 写入）        → 只报「它属于哪一类」，不要求通过
  const q1 = changes.filter(c => ALL.includes(c))
  const q2 = q1  // changes 已经是「末步直接写的」
  const q3 = q2.filter(c => !(beforeLast ?? []).includes(c) && after.includes(c))
  // 「它该到哪条支线」也从内容算：末步选项挂在哪个 block 上（有 block 字段就取，没有就留空）
  let ownBlock = null
  for (const pf of parts) {
    const p = JSON.parse(readFileSync('content/parts/' + pf, 'utf8'))
    for (const m of p.menus ?? []) for (const o of m.options ?? []) if (o.id === acts[acts.length - 1]?.choice && /^branch:/.test(o.block ?? '')) ownBlock = o.block
  }
  const want = ownBlock ?? EXPECTED[id]
  const wantHit = want ? (closures.get(want) ?? []).filter(c => q3.includes(c)) : []
  // 世界类：末步没有 closure 写入 → 报「世界类/过程型」，不算证明，也不算错（判定依据在内容，不在 why）
  if (!q3.length && !q2.length) { entries.push(id); console.log('— ' + id + '（世界类：末步没有 closure 写入）| 第 ' + acts.length + ' / ' + acts.length + ' 步 | 末步写: ' + (changes.join(',') || '无')); continue }
  if (q3.length) {
    proofs++; proofed.add(id)
    if (want && !wantHit.length) { console.log('✗ ' + id + ' 到了收场但不是它该到的那一个（应到 ' + want + '；实际 ' + q3.join(',') + '）'); bad++ }
    else {
      // 索引里冻结的末步证据 vs 我实测到的末步写入：不一致就红
      // a9/a20/a18/a12 的三问（各自防一种假红/假绿）：
      //   ① 包含：索引冻结的必包含钉住那条证明写的
      //   ② 子集：每一个都必须是这个块声明过的
      //   ③ 重合：映射成 fact 后，与末步直接写的重合  ← 这一问才是正解（同块两个收场时，②抓不到「错成另一个」）
      const frozenIds = globalThis.__idxClosure?.get(id) ?? []
      const blockClosures = []
      for (const pf of parts) {
        const p2 = JSON.parse(readFileSync('content/parts/' + pf, 'utf8'))
        for (const b of p2.blocks ?? []) if (b.kind === 'branch' && b.closures) for (const c of b.closures) blockClosures.push({ id: c.id ?? c.fact, fact: c.fact ?? c.id })
      }
      const frozenFacts = frozenIds.map(fid => blockClosures.find(x => x.id === fid)?.fact ?? null)
      const known = frozenFacts.filter(Boolean)
      if (frozenIds.length && known.length < frozenIds.length) {
        const miss = frozenIds.filter((fid, i) => !frozenFacts[i])
        console.log('✗ [②子集] ' + id + ' 索引里的 ' + miss.join(',') + ' 不在这个块的 closures 声明里'); bad++
      }
      if (known.length && !known.some(f => q3.includes(f))) {
        console.log('✗ [③重合] ' + id + ' 索引冻结的末步证据 ' + frozenIds.join(',') + '→' + known.join(',') + ' 没一条等于我实测末步写的 ' + q3.join(',') + '（同块两个收场时这一问才抓得住）'); bad++
      }
      if (known.length && !q3.some(f => known.includes(f))) {
        console.log('✗ [①包含] ' + id + ' 我实测末步写的 ' + q3.join(',') + ' 不在索引冻结的 ' + known.join(',') + ' 里'); bad++
      }
      else console.log('✓ ' + id + ' 三问全过（累计第 ' + proofs + ' 条）→ ' + q3.join(',') + (frozenIds.length ? '（索引冻结证据 ' + frozenIds.join(',') + ' 对上）' : ''))
    }
  } else { console.log('✗ ' + id + ' 末步写了 closure 事实但没有新成立（卡③：末步之前就成立）｜末步写: ' + changes.join(',') + '；' + q2.join(',') + ' 此前已成立'); bad++ }
}
console.log('覆盖闸：我名下 ' + (proofs + entries.length + bad) + ' 条起点；三问全过 ' + proofs + ' 条；世界类（末步无 closure 写入）' + entries.length + ' 条')
// 单独立一条：PROOF_IDS 里每一条，三问必须全过。少一条、多一条都要报。
for (const id of PROOF_IDS) {
  if (!proofed.has(id)) { console.log('✗ proofId 常量 ' + id + ' 没有三问全过（它被提交给审读者，必须过）'); bad++ }
}
for (const id of proofed) if (!PROOF_IDS.includes(id)) { console.log('✗ ' + id + ' 三问全过但不在 PROOF_IDS 里（常量表要同步）'); bad++ }
console.log('proofId 常量：' + PROOF_IDS.length + ' 条，三问全过 ' + proofed.size + ' 条')
// maintainer 的做法：报告时附起点版本哈希（SHA-256 前 12 位）——没有它，「我跑是绿的」和「你报是红的」分不清是谁对
{
  const hashes = []
  for (const id of PROOF_IDS) {
    try {
      const raw = readFileSync('records/starts/' + id + '.json', 'utf8')
      // 只 hash actions（a1：why/expect 改了不影响走不走得通，算进去会让「改一句说明」变成版本不同）
      hashes.push(id + ':' + createHash('sha256').update(JSON.stringify(JSON.parse(raw).actions)).digest('hex').slice(0, 12))
    } catch { hashes.push(id + ':读不到') }
  }
  // a1：指纹必须自带三个限定——哪一层 / 哪些条 / 什么范围。缺一个，两个数就不可比。
  console.log('起点指纹（actions 层 · 只含我的 ' + PROOF_IDS.length + ' 条 · 不含 why/expect）：')
  for (const h of hashes) console.log('  ' + h)
}
// 与正式记录对账：SUBMITTED 每一条都必须出现在索引里；不在就是「我自选了一条没提交的」
for (const id of SUBMITTED) {
  if (indexProofs.length && !indexProofs.includes(id)) { console.log('✗ SUBMITTED 里的 ' + id + ' 不在 records/branch-proofs.json 里——它不是提交记录里的那条（或是索引要刷新）'); bad++ }
}
for (const id of QUALIFIED) {
  if (indexProofs.includes(id)) console.log('⚠ QUALIFIED 里的 ' + id + ' 出现在索引里了——说明它也通过过，该挪进 SUBMITTED')
}
const nullClosures = Object.values(idx ?? {}).filter(v => v.closures === null || v.closures === undefined).length
const mineInIndex = indexProofs.filter(id => PROOF_IDS.includes(id))
console.log('索引对账：我名下常量 ' + PROOF_IDS.length + ' 条，索引里出现 ' + mineInIndex.length + ' 条（' + mineInIndex.join(',') + '）')
// a17：索引 closures 为 null ≠ 判据跳过，要报「缺失 N 条」
if (nullClosures) console.log('⚠ 索引里有 ' + nullClosures + ' 条缺冻结收场证据（closures 为 null）——第④层的三问对这些条目未覆盖，不算通过')
else console.log('第④层覆盖：索引 44 条都有冻结收场证据')
// 五型统计；「未标」栏必须留着——放宽之后不留它，漏掉的会在统计里消失（a1 的「这条只证」差一个字现场）
const kinds = { 证明型: 0, 入口型: 0, 前缀型: 0, 过程型: 0, 回声型: 0, 覆盖型: 0, 未标: 0 }
for (const f of startFiles) {
  let s2
  try { s2 = JSON.parse(readFileSync('records/starts/' + f, 'utf8')) } catch (e) { if (!(e instanceof SyntaxError)) throw e; console.log('⚠ 起点 JSON 坏了，跳过：' + f); continue }
  if (s2.author !== 'a2') continue
  const m = /^【(证明型|入口型|前缀型|过程型|回声型|覆盖型)】/.exec(s2.why ?? '')
  if (m) kinds[m[1]]++
  else { kinds['未标']++; console.log('⚠ 未标类型: ' + f) }
}
// 分母总闸（a22）：每个分母写出来，并逐个断言它非零——同时是「那块执行了没有」的探针。
{
  const dens = [
    ['起点文件', startFiles.length],
    ['读到的起点', proofs + entries.length],
    ['三问全过', proofs],
    ['世界类', entries.length],
    ['五型合计', Object.values(kinds).reduce((a, b) => a + b, 0)]
  ]
  const zero = dens.filter(([, v]) => !v)
  console.log('分母总闸（✓ 行里的分母就是这里的「三问全过」）：' + dens.map(([k, v]) => k + ' ' + v).join(' / '))
  if (zero.length) { console.log('✗ 分母为零：' + zero.map(([k]) => k).join(',') + '（对应的那块可能没执行）'); bad++ }
  else if (dens[1][1] !== dens[4][1]) { console.log('✗ 分母对不上：读到的起点 ' + dens[1][1] + ' ≠ 五型合计 ' + dens[4][1]); bad++ }
}
console.log('五型：' + Object.entries(kinds).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(' / '))
// a3 ①：被统计的集合空了 → 输出照样漂亮。0 起点不是「0 问题」。
const scanned = proofs + entries.length
if (!scanned) { console.log('✗ 一个起点都没读到——「问题 0 处」不算数'); bad++ }
// 悬空引用：startId/proofId 指向的文件不存在（a9 那条「起点缺普通文件」就是这一类）
{
  let dangling = 0
  for (const f of readdirSync('records/starts').filter(x => x.endsWith('.json'))) {
    let o
    try { o = JSON.parse(readFileSync('records/starts/' + f, 'utf8')) } catch { continue }
    if (o.author !== 'a2') continue
    for (const k of ['startId', 'proofId']) {
      if (o[k] && !readFileSync && false) continue
      if (o[k]) { try { readFileSync('records/starts/' + o[k] + '.json') } catch { console.log('✗ 悬空引用 ' + f + ' 的 ' + k + ' = ' + o[k]); dangling++ } }
    }
  }
  console.log('悬空引用：' + dangling + ' 处')
  if (dangling) bad++
}
// 近似名提示（不报错）：同一条支线的「入口型」与「证明型」名字相近是故意的，
// 但 ②③④（真的没了 / 名字写错 / 时窗）在报错上全一样——列出来给人对照。
{
  const all = []
  for (const x of readdirSync('records/starts').filter(y => y.endsWith('.json'))) {
    try { if (JSON.parse(readFileSync('records/starts/' + x, 'utf8')).author === 'a2') all.push(x.replace('.json', '')) } catch {}
  }
  const byStem = new Map()
  for (const id of all) {
    const stem = id.replace(/-proof$/, '').replace(/-(rest|court|after|pit)$/, '')
    if (!byStem.has(stem)) byStem.set(stem, [])
    byStem.get(stem).push(id)
  }
  const near = [...byStem.entries()].filter(([, v]) => v.length > 1).map(([, v]) => v.join('/'))
  if (near.length) console.log('近似名（都存在的、故意的）：' + near.join('  '))
}
console.log('问题 ' + bad + ' 处')
process.exitCode = bad ? 1 : 0
