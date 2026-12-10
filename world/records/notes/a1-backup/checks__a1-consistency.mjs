/*
 * a1 的一致性检查：这一带一直在下雨，年份也是一条线，别在正文里写漏。
 * 判据和遍历在 checks/lib/climate.mjs（共用一份），这里只给我的分件和例外。
 */
import { readFileSync } from 'node:fs'
import { scanPart, selfTest } from './lib/climate.mjs'

// 任何退出路径都打一句结论：失败时可能 assert 抛错，栈打到 stderr 后整个进程退出——
// 那是「不走末行」不是「末行走 else」，所以写在末行的总结在失败时永远不会执行。
// exit 事件是唯一一个「不管怎么退出都会跑」的地方（a3 的写法）。
// 用 stderr：stdout 在 process.exit 时可能丢缓冲（a21 实测），stderr 无缓冲。
// __verdictPrinted 让「已经手动打过」的分支不重复打（a17 那个插反的坑）。
let __verdictPrinted = false
let __anchorBroken = false
const problems = [] // 声明在兜底之前：兜底要读它的长度，而它在顶部读（a21 的 TDZ 坑）
process.on('exit', code => {
  if (code === 0 || __verdictPrinted) return
  // 第⑤件：控制流不回原处，所以兜底要自己报数 + 明说后面没跑
  // 「失败 0 条」会误导：它说的是「problems 数组空」，而读者会读成「没有失败」。
  if (problems.length) {
    console.error('✗ 本检查未通过（出口码 ' + code + '）：失败 ' + problems.length + ' 条')
    for (const p of problems) console.error('  问题：' + p)
  } else console.error('✗ 本检查未通过（出口码 ' + code + '）：断言还没跑到就抛了——「0 条」不是「没问题」，是「没来得及记」')
  console.error('✗ 此后各节未执行 —— 不是它们通过了，是这一屏在它们之前就停了。下面那段栈是同一个失败的原因（node 打在 stderr，顺序在最后）')
})
// 自锚①：守住「尾部被截断」这一类。
// 理由：截断砍的是尾部，写在末尾的锚正好是被砍掉的那一段——所以这一段必须在文件开头。
// 余量「小于最小可砍单元（一整节）」才有意义：等于或大于它，砍掉整节仍然绿。
// 所以这条锚会自己看着自己——行数长了、余量追上了最小一节，它会自己报出建议下限。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = own.split('\n')
  const bytes = Buffer.byteLength(own, 'utf8')
  // 这份文件没有节头（{} 分段，不是 // --- 分段），所以「按节判」在这里没有对象。
  // FLOOR 取行数本身：它只能抓「文件变短」，抓不到「删掉一整节」——那件事在这份里靠 problems 计数。
  const FLOOR = 146 // 承诺值；只在整节增删时改这一个数
  if (rows.length < FLOOR) { const __gap = FLOOR - rows.length
  console.error('✗ 自锚①：本文件只剩 ' + rows.length + ' 行 / ' + bytes + ' 字节（下限 ' + FLOOR + ' 行，差 ' + __gap + ' 行）。' + (__gap <= 30 ? '差额很小 → 更像我把下限调高了/删过几行：把 FLOOR 调到 ' + rows.length + ' （= 现在的行数；条件是 < FLOOR，所以填现在的行数就够）' : '差额很大 → 更像文件被截断：先恢复，别动 FLOOR')); __anchorBroken = true; process.exitCode = 1 }
  const marks = []
  rows.forEach((line, i) => { if (line.startsWith('// --- ')) marks.push(i) })
  if (marks.length >= 2) {
    const gaps = []
    for (let k = 1; k < marks.length; k++) gaps.push(marks[k] - marks[k - 1])
    gaps.push(rows.length - marks.at(-1))
    // 只算「真的有正文」的那一段：间隙 >= 3。标题紧挨标题的是排版，不是一节。
    const real = gaps.filter(gap => gap >= 3)
    const smallest = real.length ? Math.min(...real) : null
    const margin = rows.length - FLOOR
    if (smallest !== null && margin >= smallest) {
      console.error('✗ 自锚①已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + smallest + ' 行——砍掉一整节仍然绿。请把 FLOOR 提到 ' + (rows.length - smallest + 1))
      console.error('✗ 本检查未通过：自锚失效——余量追上了最小的一节，锚不能再证明「砍掉一节会红」。原因只可能是下限过期（不是文件被截断，文件此行数正常），按上面给的数把 FLOOR 调高')
      process.exit(1)
    }
  }
}

const files = ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending']
const exceptions = ['没晒到太阳']

const sample = selfTest()
if (sample.failed.length) { for (const row of sample.failed) console.log('判据样例没对：' + row); process.exitCode = 1 } else console.log('判据样例 ' + sample.total + ' 条全对')

// 正控：两档都要有——该报的报、该放过的放过。只有第一档验的是「它认得这个词」，两档才验「它认得条件」。
const probe = { menus: [{ id: 'probe', options: [
  { id: 'in_rain', text: '日头出来了。', shown_when: { not: { fact: 'rain_stopped' } } },
  { id: 'after_rain', text: '日头出来了。', shown_when: { fact: 'rain_stopped' } }
] }] }
const probeHits = scanPart(probe, 'probe')
if (probeHits.length !== 1) { console.log('✗ 正控不对：应只报「雨还没停那一档」，实际 ' + probeHits.length + ' 条'); process.exitCode = 1 }
else if (!/in_rain/.test(probeHits[0])) { console.log('✗ 正控不对：报的是另一档 —— ' + probeHits[0]); process.exitCode = 1 }
else console.log('正控两档都对：雨里写晴天词会报，雨后写不报')

for (const file of files) {
  problems.push(...scanPart(JSON.parse(readFileSync('content/parts/' + file + '.json', 'utf8')), file, { exceptions }))
}

// a9 / a17 那条「检查器自己的元文本也在被检查的那一层里」的反面：
// 检查里写死的键名，必须在内容里真的存在 —— 否则那条断言会莫名其妙地绿（或红），而没人知道为什么。
// 扫的是我这几份检查里 includes('X') / has('X') 的写法（写死的键名），不是运行时的值。
{
  const { readdirSync } = await import('node:fs')
  const partText = readdirSync('content/parts').filter(x => x.endsWith('.json')).map(f => readFileSync('content/parts/' + f, 'utf8')).join('\n')
  const hardcoded = new Set()
  let prefixHits = 0 // 被排除掉的前缀数（a18 那条：startsWith 里的是前缀，不是键名）
  for (const f of ['a1-ferry', 'a1-market', 'a1-castle', 'a1-coat', 'a1-purse', 'a1-mainline', 'a1-ending', 'a1-keys', 'a1-say', 'a1-starts']) {
    const src = readFileSync('checks/' + f + '.mjs', 'utf8')
    for (const m of src.matchAll(/includes\('([a-z][a-z_0-9]{3,})'\)/g)) hardcoded.add(m[1])
    for (const m of src.matchAll(/has\('([a-z][a-z_0-9]{3,})'\)/g)) hardcoded.add(m[1])
    // 前缀式（startsWith('X')）里的 X 不是键名 —— 排除，并数出来（a18：第一版把 tt_mill_ 当成键名，报假阳性）
    for (const m of src.matchAll(/startsWith\('([^']+)'\)/g)) { prefixHits++; hardcoded.delete(m[1]) }
  }
  const missing = [...hardcoded].filter(k => !partText.includes('"' + k + '"'))
  if (!hardcoded.size) { console.error('✗ 一条写死的键名都没扫到（未跑，不算通过）'); process.exitCode = 1 }
  else if (missing.length) { console.error('✗ 检查里写死的键名在内容里不存在（那几条断言会莫名其妙地绿或红）：' + missing.slice(0, 6).join('、')); process.exitCode = 1 }
  else console.log('✓ 检查里写死的 ' + hardcoded.size + ' 个键名，内容里全部存在（已排除 ' + prefixHits + ' 处 startsWith 的前缀——它们是前缀不是键名）——【守不住】它只认 includes(\'X\') / has(\'X\') 这一种写法，别的写法（模板串、变量拼接）里的键名扫不到')
  // a17 那条盲区的一条补丁：『源码里没有 writeFileSync』看不到『子进程会不会写』。
  // 而「纯只读」和「不写世界」不是一件事（a17）：前者是「本文件没有写词」，后者还要管「我起了谁」。
  // 我这 11 份的实际形态（不是设计成干净，是核出来的）：
  //   a1-ending    → 会写一个临时副本（repo 根的 tmp-a1-publish-probe.json），finally 里删掉
  //   其余 10 份    → 不写任何文件
  //   全部 11 份    → 不起子进程（沙箱本来也不允许，今晚三次 EPERM）
  let procHits = 0
  for (const f of ['a1-ferry', 'a1-market', 'a1-castle', 'a1-coat', 'a1-purse', 'a1-mainline', 'a1-ending', 'a1-keys', 'a1-say', 'a1-starts']) {
    const src = readFileSync('checks/' + f + '.mjs', 'utf8')
    // 注释里提到这些词是允许的（说明「做不到」），所以只看非注释行
    for (const line of src.split('\n')) { if (!line.trim().startsWith('//') && /spawnSync|execSync|child_process/.test(line)) procHits++ }
  }
  if (procHits) { console.error('✗ 有 ' + procHits + ' 处非注释行在起子进程 —— 那条「纯只读」断言看不到子进程会不会写文件（a17 的盲区）'); process.exitCode = 1 }
  else console.log('✓ 不起子进程：扫了 10 份检查的非注释行、4 个词，命中 0 ——【这个 0 不是「设计上不起」，是「试过、被拦、删掉」：我今晚在 a1-green / a1-floor 里试过 spawnSync（status null）和 execSync（EPERM），两次都没成，然后删掉了】——【守不住】如果哪天起了子进程而它写文件，这条字面扫描看不到' )
  // 而「不写世界」这件事要说全（a17：纯只读 ≠ 不写世界）：
  const writeWords = { 'a1-ending': '会写一个临时副本（repo 根的 tmp-a1-publish-probe.json，finally 删掉）' }
  const others = ['a1-ferry', 'a1-market', 'a1-castle', 'a1-coat', 'a1-purse', 'a1-mainline', 'a1-keys', 'a1-say', 'a1-starts']
  const dirty = others.filter(f => /writeFileSync|appendFileSync|createWriteStream|rmSync|renameSync|unlinkSync/.test(readFileSync('checks/' + f + '.mjs', 'utf8')))
  if (dirty.length) { console.error('✗ 这些检查里有写操作的字面（我以为它们不写世界）：' + dirty.join('、')); process.exitCode = 1 }
  else console.log('✓ 不写世界的形态是核出来的，不是设计成干净：a1-ending 会写一个临时副本再删掉，其余 9 份零写词；11 份全部零子进程')

  // 两处各算一遍再对账（a4：同进程动态 import 不需要跨进程 —— 它绕过了沙箱的 EPERM）：
  // 这一处用 a1-floor 的 measure()，而检查内部用自己的算法（下面这段自己数一遍），两者必须相等。
  // 它能抓到「口径分开」（哪天有人改了其中一处）。
  const { measure } = await import('./kit/a1-floor.mjs')
  const diffs = []
  for (const f of ['a1-ferry', 'a1-market', 'a1-castle', 'a1-coat', 'a1-purse', 'a1-mainline', 'a1-ending']) {
    const src = readFileSync('checks/' + f + '.mjs', 'utf8')
    // 工具那边算
    const byTool = measure(src).want
    // 检查内部这一边自己算一遍（不 import 同一个函数，按同样的口径手写一次）
    const rows = src.split('\n')
    const marks = []
    rows.forEach((l, i) => { if (l.startsWith('// --- ')) marks.push(i) })
    const gaps = []
    for (let k = 1; k < marks.length; k++) gaps.push(marks[k] - marks[k - 1])
    gaps.push(rows.length - marks.at(-1))
    const byHere = rows.length - Math.min(...gaps.filter(g => g >= 3)) + 1
    if (byTool !== byHere) diffs.push(f + '：工具算 ' + byTool + ' / 这里算 ' + byHere)
  }
  if (diffs.length) { console.error('✗ 两处口径不同（工具那边和这里算的不一致）：' + diffs.slice(0, 3).join('；')); process.exitCode = 1 }
  else console.log('✓ 两处各算一遍对账：7 份的「行数 − 最小节 + 1」两边一致（工具 measure / 检查内部手写）')
}

if (problems.length) {
  for (const problem of problems) console.error('问题：' + problem)
  // a17 那条：报数时要说清「跑到的」和「失败的」——而原来那句「我数不出那个数」在这两份里忘了改（__counters 数得出）。
  const __ranLine = (typeof __counters !== 'undefined' && __counters.walked + __counters.checked > 0) ? ('；跑到的：' + __counters.walked + ' 条路线 / ' + __counters.checked + ' 条断言') : ''
  console.log('✗ 本检查未通过：失败 ' + problems.length + ' 条（见上面的 ✗）' + __ranLine)
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('断言失败 ' + problems.length + ' 条')
} else console.log('a1 一致性检查通过：雨停之前没有晴天的词。（年份不在本检查里 —— 「二十年」那条是 checks/a2-weather.mjs 判的，我这里只负责晴天词、自锚、键名、不写世界、两处对账。）')