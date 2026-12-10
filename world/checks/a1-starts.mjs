/*
 * a1 的起点检查：我名下每条登记起点都要能从头走通，且动作序列没被我悄悄改过。
 *
 * 两条通道 + 一条补充：
 *   ① 代码里的 START_FINGERPRINTS（choice-only 的 sha256 前 8 位）—— 改动作必须动代码，动代码必须跑绿
 *   ② records/notes/a1-start-fingerprints.md 里那份只是索引，防「算了但没留下」，不能当原值
 *   ③ 第三通道含 outcome：因为 ① 对「同一条路走不同档」完全看不见
 *      （实测：castle-slip-seen 把 partial 改成 success，① 的指纹一个字节都不动，③ 变了）
 *
 * 它守不住的：不核「我在哪一屏」—— 每一步从当前 position 取 id，找不到就报，所以错屏会立刻显形；
 * 但它判不了「这条路线证明的那件事还成不成立」，那要人去读正文。
 */
import { openGame, openPosition, openRegistered, choose } from './kit/index.mjs'
const openRegisteredStart = async (api, id) => (await openRegistered(api, id)).position
import { readdirSync, readFileSync } from 'node:fs'

// 第一层参照（a9 / a8 的形态）：指纹写进代码，改它必须动代码、还要跑绿。
// 口径：actions 里每一项的 choice 拼成数组，JSON.stringify 后 sha256 前 8 位（不含 seed / outcome）。
// 第二层（notes 里那份）只是索引——它防「我算了但没留下」，不能当原值。
const START_FINGERPRINTS = {
  'bailer-grimm': 'cf6f800f',
  'bailer-home': '0ee49d1d',
  'barrow-north': '54c04c96',
  'bell-irma': 'e1170210',
  'bridge-after': '748dba9d',
  'cassian-after-king': '2830a5a6',
  'cassian-after-rain': '0d7a66e9',
  'cassian-after-seal': 'ee4b153e',
  'cassian-back-north': 'df70c085',
  'cassian-didnt-dare': '5e67d512',
  'cassian-favour-north': '9256791e',
  'cassian-forced': '0549a263',
  'cassian-north': '5cb0a3f2',
  'cassian-paid-north': 'cc4e6aaa',
  'cassian-son-letter': '913b7bd1',
  'castle': '632a4be6',
  'castle-backyard-night': 'cd583551',
  'castle-bribe-doorman': '732a6b40',
  'castle-doorman-remembers': '62b32b36',
  'castle-in': '3dc0207d',
  'castle-king-awake': '06d10332',
  'castle-king-recognizes-coat': '04bc08c6',
  'castle-kitchen-backstairs': '20feae58',
  'castle-lode-orders': '5218d503',
  'castle-lode-waits': 'bd5b3b46',
  'castle-luoen-gate-count': '75662879',
  'castle-luoen-three': '7b887056',
  'castle-luoen-why-stand': '3980330f',
  'castle-night': 'c65ef964',
  'castle-queen-greets': '086adb34',
  'castle-seville-three': 'd481c91b',
  'castle-seville-watch-again': '5712a80e',
  'castle-slip-seen': '5c4d04bf',
  'castle-slip-thrown': '5c4d04bf',
  'castle-stair-listen': '131c5b20',
  'castle-stair-listen-twice': '7c615e1a',
  'castle-stair-look-again': '9b1f2775',
  'castle-yard-first-look': '27ed7fc8',
  'chapel-candle-truth': '50618e07',
  'chapel-first-look': '2e2d6313',
  'chapel-ira-edge': 'ee805f59',
  'chapel-irma-candles': '781934cb',
  'chapel-irma-shelf': '9ef79ccf',
  'chapel-irma-yearbook': 'ba53fe02',
  'chapel-kneelers': 'cb8dd7c1',
  'coat': '4b13a8eb',
  'coat-queen': 'b09f5c02',
  'coat-read': '9a87e0a4',
  'coat-told': '14113b08',
  'doorman-not-me': '9c97cde5',
  'doorman-one-word': '9b036559',
  'ferry': '3ff26b1b',
  'ferry-after-rain-landing': '6ce73c0c',
  'ferry-after-rain-look': 'c1d57c15',
  'ferry-close-deck': '064deed5',
  'ferry-dog': 'f1088508',
  'ferry-dog-who': '1593c752',
  'ferry-force': 'ecdc4e24',
  'ferry-force-oar': '78d46880',
  'ferry-hears-square': '3e6ac66c',
  'ferry-look-again': '538687da',
  'ferry-look-landing': '97cd8f83',
  'ferry-mended-oar': 'ab5054bc',
  'ferry-money-question': '4fa8aa2d',
  'ferry-oar': '40ac0151',
  'ferry-road': 'e7f26c38',
  'ferry-says-changes': '6625e22a',
  'ferry-splice': '585a17c3',
  'ferry-woman': 'd3037dad',
  'flag-hoisted': 'a57193fc',
  'flag-hoisted-think': '0b0ada1a',
  'flat': 'd2d35d0a',
  'flat-after-rain-look': '73ebf917',
  'flat-end': '6f653336',
  'flat-informed': '7f8fe07b',
  'flat-listen-water': '8450d414',
  'flat-look-hollows': '871687a8',
  'flat-pay': '2bed79dc',
  'flat-return': 'ff9206db',
  'flat-visit': '9798f359',
  'flat-watch-lake': '7e8dbf08',
  'gate-after-rain-look': '710d94bf',
  'gate-beggar-three': '57bc92aa',
  'gate-first-look': 'b6e1c025',
  'gate-one-word': '8a60960c',
  'grimm-drink': '7a22848a',
  'grimm-looked': 'e005d584',
  'grimm-punts-after-rain': 'c17dc9c9',
  'grimm-upstream-return': 'ef1ebff2',
  'grimm-what-comes-next': 'f5c0e30b',
  'irma-that-was-one-stroke': '6b53a8cc',
  'king-awake-queen-coat': 'b0a5abf7',
  'king-room-stay': 'ccc7a6e7',
  'kitchen-tray': '78764c02',
  'leave-after-rain': '5a9915b1',
  'li-again-after': '538403ee',
  'li-sewed-forty': 'e349904e',
  'li-she-put-it-on': '050618fc',
  'lode-note': 'a334cc05',
  'luoen-doesnt-want-the-name': 'f02504ec',
  'luoen-gets-parcel': '4ddd592d',
  'luoen-hears-about-weiqi': '8fbd4dbe',
  'luoen-queen-door': '79e1fd65',
  'luoen-relieved': '63d973a2',
  'luoen-same-lock': '62f6580e',
  'luoen-where-book': 'e4e771f7',
  'market': 'ac18959c',
  'market-after-rain-mother': 'a790ac91',
  'market-afternoon': '86d9e72d',
  'market-buy-herb-give': '7f8e84e4',
  'market-cassian-look': '4115b374',
  'market-cassian-stood': '67a36701',
  'market-child-left': '3478ff5b',
  'market-coin-carry': '44534e49',
  'market-empty-corner': '294ec104',
  'market-empty-new-mat': 'e1b8296e',
  'market-first-late': 'f2fb1919',
  'market-gone': 'dbd7303d',
  'market-haggle-free': 'acfbfa57',
  'market-haggle-herb': 'acfbfa57',
  'market-haggle-no': 'acfbfa57',
  'market-healed-look': 'c444af9a',
  'market-help': 'b81636b6',
  'market-herb-remembered': '7d0a5f3d',
  'market-ni-again': '751fbc7a',
  'market-ni-flower': '9f431ab4',
  'market-sick-mother': '1eab3a83',
  'market-snatch': 'dff72890',
  'market-snatch-caught': '376b9c60',
  'market-snatch-partial': 'cca7bb76',
  'market-stall-year': '28257f80',
  'market-stop-failed': '23cc16b0',
  'market-theft-cassian': 'fabc19b3',
  'market-walk-again': '1d0ade26',
  'market-walk-around': 'd7807abc',
  'mother-extra-herb': '284377cf',
  'new-ruler': '4a2698c8',
  'ni-after-rain': '024da4fe',
  'ni-flower-to-child': 'd4cdf7f7',
  'ni-outside-the-stall': '12450c3f',
  'ni-seen-again-after': 'dac6c5ca',
  'promise-leave': 'f96753fb',
  'promise-pay': '8e19c27d',
  'purse-return': '9f50078f',
  'queen': 'fb20eece',
  'queen-answers-herself': '7c83503f',
  'queen-coat-folded': '3ce0e7a6',
  'queen-folds-his-shape': '4259e035',
  'queen-hears-healer': '3a66671d',
  'queen-knew-it-was-there': '17d1a80c',
  'queen-li-again': '5d26dd56',
  'queen-li-three': '76befbe6',
  'queen-now-she-knows': '4914d0c1',
  'queen-sews-it-back': '1e6bb0ce',
  'queen-she-keeps-nothing': '97fe9664',
  'queen-stay-awhile': '762cc48d',
  'queen-truth-after-rain': '5c59b257',
  'queen-wait-letter': '40002f86',
  'queen-wears-coat': '2becf500',
  'queen-wears-it-now': '2e8c54ff',
  'queen-what-she-wants': 'd3996257',
  'queen-word': 'd4a34d51',
  'regent-after': '2ff10aed',
  'regent-gate': 'b08079bc',
  'regent-note': '380da326',
  'road-after-rain': '6766a69c',
  'road-after-seal': 'c189cb10',
  'road-west-rest': '6f406b12',
  'roster-price': 'a5f88ec4',
  'secret-sold': 'ebb2d907',
  'secret-sold-high': 'cc4bfe07',
  'seville-knew-about-son': 'd75eaa37',
  'seville-ledger-after-rain': '5f82deaa',
  'seville-ledger-new-book': 'cb2cb2e7',
  'seville-ledger-roll': '36e0cb49',
  'seville-never-minds-others': '69d35ee2',
  'seville-seal-after-exposed': 'b3270045',
  'seville-shuts-ledger': '7a07c8d4',
  'seville-waited-forty': '708bfef7',
  'seville-why-not-himself': 'b62e3092',
  'stair-look-below': 'f3c33baa',
  'walked-away': 'e7ed40df',
  'watch-book-read': '9cd10496',
  'weiqi-keeps-name': '7b444b07',
  'weiqi-key-opens': '2b2e16e3',
  'weiqi-nine-years': '3a4a6f1d',
  'weiqi-sells-name': 'ff176c5a',
  'weiqi-strike-name': '5925731b',
  'weiqi-the-name-is-mine': '4dcc343b',
  'weiqi-the-shoes': '33a5f30a',
  'yard-after-seal': '99fd6c5d',
  'yard-seville-watches': 'e03a3bda',
}


// choose 包一层：找不到选项时抛一个「说得清是哪一步」的错。
// 因为 find() 返回 undefined 再交给 choose，会抛 TypeError（Cannot read properties of undefined (reading 'id')），
// 而那句 TypeError 不告诉你「哪一步没找到」。兜底能说「抛了」，说不出「抛在哪」——a21：加上抛出位置才是现状。
// 任何退出路径都打一句结论：失败时可能 assert 抛错，栈打到 stderr 后整个进程退出——
// 那是「不走末行」不是「末行走 else」，所以写在末行的总结在失败时永远不会执行。
// exit 事件是唯一一个「不管怎么退出都会跑」的地方（a3 的写法）。
// 用 stderr：stdout 在 process.exit 时可能丢缓冲（a21 实测），stderr 无缓冲。
// __verdictPrinted 让「已经手动打过」的分支不重复打（a17 那个插反的坑）。
let __verdictPrinted = false
let __anchorBroken = false
process.on('exit', code => { if (code !== 0 && !__verdictPrinted) console.error('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
// 自锚①：守住「尾部被截断」这一类。
// 理由：截断砍的是尾部，写在末尾的锚正好是被砍掉的那一段——所以这一段必须在文件开头。
// 余量「小于最小可砍单元（一整节）」才有意义：等于或大于它，砍掉整节仍然绿。
// 所以这条锚会自己看着自己——行数长了、余量追上了最小一节，它会自己报出建议下限。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = own.split('\n')
  const bytes = Buffer.byteLength(own, 'utf8')
  const FLOOR = 402 // 承诺值；只在整节增删时改这一个数
  if (rows.length < FLOOR) { const __gap = FLOOR - rows.length
  console.error('✗ 自锚①：本文件只剩 ' + rows.length + ' 行 / ' + bytes + ' 字节（下限 ' + FLOOR + ' 行，差 ' + __gap + ' 行）。' + (__gap <= 30 ? '差额很小 → 更像我把下限调高了/删过几行：把 FLOOR 调到 ' + rows.length + ' （= 现在的行数；条件是 < FLOOR，所以填现在的行数就够）' : '差额很大 → 更像文件被截断：先恢复，别动 FLOOR')); __anchorBroken = true; process.exitCode = 1 }
  const marks = []
  rows.forEach((line, i) => { if (line.startsWith('// --- ')) marks.push(i) })
  // 【数据表不算「正文」】（2026-12-06 修）：
  // 这个文件里最大的一段是 START_FINGERPRINTS —— 那是【数据】，不是可砍的正文。
  // 而它每加一条起点就长一行：于是「余量 = 行数 − FLOOR」被它的增长撑大，
  // 锚就会自己失效（实测：从 58 条补到 192 条之后，余量 179 ≥ 最小节 46）。
  // 所以余量要按【数据表之外的行数】算 —— 那才是锚真正想守的那部分。
  const dataFrom = rows.findIndex(l => l.startsWith('const START_FINGERPRINTS = {'))
  const dataTo = dataFrom < 0 ? -1 : rows.findIndex((l, i) => i > dataFrom && l === '}')
  const dataLines = (dataFrom >= 0 && dataTo > dataFrom) ? (dataTo - dataFrom + 1) : 0
  const codeRows = rows.length - dataLines
  if (dataLines === 0) { console.error('✗ 自锚①：找不到 START_FINGERPRINTS 那段数据表 —— 这条判据没有可扣的对象，等于没跑（不是通过）'); __anchorBroken = true; process.exitCode = 1 }
  if (marks.length >= 2) {
    const gaps = []
    for (let k = 1; k < marks.length; k++) gaps.push(marks[k] - marks[k - 1])
    gaps.push(rows.length - marks.at(-1))
    // 只算「真的有正文」的那一段：间隙 >= 3。标题紧挨标题的是排版，不是一节。
    const real = gaps.filter(gap => gap >= 3)
    const smallest = real.length ? Math.min(...real) : null
    const margin = codeRows - FLOOR
    if (smallest !== null && margin >= smallest) {
      console.error('✗ 自锚①已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + smallest + ' 行——砍掉一整节仍然绿。请把 FLOOR 提到 ' + (codeRows - smallest + 1) + '（口径：正文行数 = 总行数 ' + rows.length + ' − 数据表 ' + dataLines + ' 行）')
      console.error('✗ 本检查未通过：自锚失效——余量追上了最小的一节，锚不能再证明「砍掉一节会红」。原因只可能是下限过期（不是文件被截断，文件此行数正常），按上面给的数把 FLOOR 调高')
      process.exit(1)
    }
  }
}

const started = Date.now()
// 自锚坏了就不跑断言：在残缺的文件上跑断言会给出假结果。
if (__anchorBroken) {
  console.error('✗ 自锚坏了，后面的断言没有跑——这一屏不是通过，是没验')
  __verdictPrinted = true
  process.exitCode = 1
  throw new Error('自锚失效：文件被截断或锚不唯一，断言没有跑')
} else {
const api = await openGame()
const dir = new URL('../records/starts/', import.meta.url)
const all = readdirSync(dir).filter(f => f.endsWith('.json'))
const mine = []
// a18 那条：我的 348 条起点读的是全库，其中 341 条是别人的 —— 而别人可能此刻正在写它。
// 原来这里是 `catch {}`：读不出来就静默跳过，于是分母从 348 悄悄变成 347，而屏幕上什么都不说。
// 现在读不出来的要数出来、要报「没判」，而不是让它消失。
const unreadable = []
for (const f of all) {
  try { const j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); if (j.author === 'a1') mine.push({ file: f, row: j }) }
  catch (error) { unreadable.push(f + '（' + String(error.message).slice(0, 40) + '）') }
}
if (unreadable.length) { console.error('⚠ ' + unreadable.length + ' 条起点读不出来（别人可能正在写）——不是「不存在」，是「没判」：' + unreadable.slice(0, 3).join('、')); process.exitCode = 1 }
else console.log('· 起点读取：' + all.length + ' 条都读得出来（其中我的 ' + mine.length + ' 条）——【守不住】别人在我读的那一刻正在写，这一条只看得到「读得出来/读不出来」，看不到「读到了半截」')
const pick = (p, id) => p.menu.choices.find(c => c.id === id)
// 版本指纹：只 hash 文件名 + actions（不含 why/expect）——那两个字段改了不影响走不走得通。
// 用处：两边跑出来对不上，就是「文件版本不同」；对得上而结果不同，就是「世界不同」。
{
  const { createHash } = await import('node:crypto')
  // 【删掉一个死通道】（a9 那一格的镜像）：这里原来有一行 `const h = createHash('sha1')`，
  // 它 update 了「文件 + 完整 actions（含 outcome）」，而**从来没有 digest 过** —— 它一个数都不产出。
  // 而它长得像一个通道：它算的东西正好是第三条通道该算的。所以它比「没有」更坏：
  // 看起来「我的走法指纹里已经含 outcome 了」，而实际上那一层从来没被报出来过。
  // 现在这个角色由下面第三条通道承担（它有 digest、有输出）。
  const n = mine.reduce((s, m) => s + (m.row.actions ?? []).length, 0)
  // 层要写清：这是 actions 子集（不是 maintainer 报的那个「整个 JSON 对象」层）。两层的数永远不同。
  // maintainer 抓到的：这一行原来 hash 的是【完整 actions】（含 outcome），而下面那句文案自称 choice-only。
  // 那正是我今晚在别人身上指出过的同一件事 —— 同一份检查里跑两个投影。
  // 现在两处都是 choice-only，和常量表 / notes / 第 151 行的逐条同一口径。
  const routesSha = createHash('sha256')
  for (const { file, row } of mine.slice().sort((a, b) => a.file.localeCompare(b.file))) routesSha.update(file + ':' + JSON.stringify((row.actions ?? []).map(x => x.choice ?? x)) + ';')
  console.log('· 起点指纹（口径：choice-only，与常量表 / notes 同；不是完整 actions、也不是整份 JSON）：' + mine.length + ' 条 / ' + n + ' 步 → sha256 前 12 位 ' + routesSha.digest('hex').slice(0, 12))
  // 第三条通道（a1 这一轮补的）：把 outcome 也算进去 ——
  // 因为前两条都是 choice-only，而「同一条路走不同档」在它们上面完全看不出来。
  // 实测过三次：haggle_herb / slip_in / force 的三档，choice-only 指纹全同，而正文与后果完全不同。
  // 它不替换前两条（那两条要和 notes / 常量表保持一致），只是多报一个数。
  const withTier = createHash('sha256')
  for (const { file, row } of mine.slice().sort((a, b) => a.file.localeCompare(b.file))) withTier.update(file + ':' + JSON.stringify((row.actions ?? []).map(x => (typeof x === 'object' ? [x.choice, x.outcome ?? null] : [x, null]))) + ';')
  console.log('· 起点指纹（第三通道，含 outcome）：sha256 前 12 位 ' + withTier.digest('hex').slice(0, 12) + ' —— 这一条能分开「同一条路走不同档」，前两条分不开')

  // 逐条列：报告里报哪条，就查哪条——总数指纹只能回答「整批是不是同一份」。
  // 口径必须和常量表 / notes 一致（choice-only）——我原来这一行算的是完整 actions，
  // 于是同一份检查里跑着两个投影，而我今晚刚在别人身上指出过这同一件事。
  const per = mine.slice().sort((a, b) => a.file.localeCompare(b.file)).map(({ file, row }) => file.replace('.json', '') + ':' + createHash('sha256').update(JSON.stringify((row.actions ?? []).map(x => x.choice ?? x))).digest('hex').slice(0, 8))
  console.log('  逐条走法指纹（报告里报哪条，就查哪条）：' + per.join(' '))
  console.log('  对不上=版本不同；指纹同而结果不同=世界不同')
}
let bad = 0
let steps = 0
for (const { file, row } of mine) {
  try {
    let p = await openPosition(api, row.seed ?? 1)
    for (const a of row.actions ?? []) {
      const id = typeof a === 'string' ? a : a.choice
      const o = pick(p, id)
      if (!o) throw new Error('没有这一项：' + id)
      p = await choose(api, p, o, typeof a === 'object' ? a.outcome : undefined)
      steps++
    }
  } catch (error) { bad++; console.error('✗ ' + file + '：' + error.message.slice(0, 90)) }
}
// --- 提交过的五条 proofId：钉成常量，各自核「末步直接写、由不成立变成立」 ---
// 为什么不钉 35 条：那 30 条是我自己的验证路线，从来没当过 proofId；钉了会让常量随我改路线而过期。
// 从共用的证明索引里读，不从我记忆里读：records/branch-proofs.json 是正式通过记录导出的。
const index = JSON.parse(readFileSync(new URL('../records/branch-proofs.json', import.meta.url), 'utf8'))
const MY_BRANCHES = ['b1', 'b4', 'b6', 'b7', 'b9']
const PROOFS = {}
for (const b of MY_BRANCHES) {
  const row = index[b]
  if (!row) { console.error('✗ 证明索引里没有 ' + b + '（索引过期，跑 node checks/kit/export-branch-proofs.mjs）'); process.exitCode = 1; continue }
  // 收场事实：从 blockId 的 closures 里找那一个（一条支线可能多个收场，取这条路线末步写的那个）
  PROOFS[row.blockId] = [row.proofId, null] // 收场事实待下面从 CLOSURES 里按末步推出来
}
// 块自己声明的收场：索引里冻结的是 closures[].id，对账要换成 fact（a18 报的语义）
const CLOSURES = {}
for (const f of readdirSync(new URL('../content/parts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
  // a17：这条 try/catch 是【死代码】—— 分件由 openGame() 在更早一层就载入并拦住了，而它失败时整份检查已经停下。
  // 留着它只是为了让这个 for 在语法上不依赖外部状态；它不代表这里防住了「有人正在写分件」。那种情形由开局那一句说清。
  let j; try { j = JSON.parse(readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')) } catch { continue }
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    if (typeof node.id === 'string' && node.kind === 'branch') {
      CLOSURES[node.id] = (node.closures ?? []).map(c => typeof c === 'string' ? { id: c, fact: c } : { id: c.id ?? c.fact, fact: c.fact ?? c.id })
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v)
  }
  walk(j)
}
// 三问，各防一种假红/假绿：
//   ① 包含：索引冻结的必须包含「钉住那条证明写的收场」——由下面 ④ 的「末步直接写」回答
//   ② 子集：每一个冻结的 id 必须是这个块声明过的——只做这一条会假绿（同块两个收场时，错成另一个也对得上）
//   ③ 重合：把 id 映射成 fact，与末步的 changes 重合——这一步是结构映射，不是我从记忆里挑
// 纯函数：给定一个块声明的收场和目标记冻结的 id，返回哪几个是「不在本块声明里」。
// 抽出来是为了能自测——那条分支在真内容里走不到（索引不会含非法 id）。
const unclaimed = (declared, frozenIds) => frozenIds.filter(id => !declared.some(c => c.id === id))
const PROOF_PLAN = []
let proofBad = 0
for (const branch of Object.keys(PROOFS)) {
  const b = MY_BRANCHES.find(x => index[x] && index[x].blockId === branch)
  const row = b ? index[b] : null
  if (!row || !(row.closures ?? []).length) { proofBad++; console.error('✗ ' + branch + ' 的索引条目没有冻结的 closures（导出时缺末步证据）'); continue }
  const declared = CLOSURES[branch] ?? []
  const stray = unclaimed(declared, row.closures)
  for (const id of stray) { proofBad++; console.error('✗ ' + branch + ' 冻结的收场 ' + id + ' 不在本块声明的 closures 里（声明的是 ' + declared.map(c => c.id).join('/') + '）') }
  for (const id of row.closures) {
    const hit = declared.find(c => c.id === id)
    if (hit) PROOF_PLAN.push([branch, row.proofId, hit.fact])
  }
}
for (const [branch, route, fact] of PROOF_PLAN) {
  try {
    const run = await openRegisteredStart(api, route)
    const v = run.menu.audit?.view ?? {}
    const has = (v.facts ?? []).includes(fact)
    const direct = (run.record?.changes ?? []).map(String).some(x => x.startsWith('fact:' + fact + ' ='))
    if (!has) { proofBad++; console.error('✗ ' + branch + ' 的 proofId ' + route + ' 末态没有 ' + fact) }
    else if (!direct) { proofBad++; console.error('✗ ' + branch + ' 的 proofId ' + route + ' 的末步没有直接写 ' + fact + '（不是它挣来的）') }
  } catch (error) { proofBad++; console.error('✗ ' + branch + ' 的 proofId ' + route + ' 跑不通：' + error.message.slice(0, 60)) }
}
if (!proofBad) console.log('✓ 五条提交过的 proofId：末步都直接写了各自支线的收场，由不成立变成立')
else process.exitCode = 1

// 开关式自测（a2 的形态）：验「纯函数会不会把非法的 id 挑出来」。默认关闭，不会成为平时也在跑的假数据。
if (process.env.A1_SELFTEST) {
  const got = unclaimed([{ id: 'a', fact: 'fa' }], ['a', 'b'])
  if (got.length === 1 && got[0] === 'b') console.log('✓ 自测：unclaimed 挑出了非法 id（『冻结的收场不在本块声明里』那条分支是活的）')
  else { console.error('✗ 自测不过：unclaimed 应只挑出 b，实际 ' + JSON.stringify(got)); process.exitCode = 1 }
}

// --- 覆盖率基线：不是「我验过」，是「这个数不要涨」（a18 的第③条） ---
// 数的是「有真后果（会改世界）但从没被我的起点或检查点过的选项」。
// **它不是「覆盖率」。按 a18 那条「桶 vs 轴」：① 是桶（实走验过的那些选项），②③ 是对【同一批剩下的】的两个轴。**
// 所以这 25 个不是「② 若干 + ③ 若干 = 25」，而是【同一批 25 个，两个轴】：
//   ② 轴：它们写下的名字有没有读者（可机判）
//   ③ 轴：它们被玩家看见时的读感（只有人判）
// 这条断言的承诺只是「这批不要变大」——不承诺我验过多少。
{
  const UNCLICKED_BASELINE = 25 // 承诺值；补了新覆盖就调低，加了新选项而没覆盖就会红
  const { readdirSync: rd, readFileSync: rf2 } = await import('node:fs')
  const clicked = new Set()
  for (const f of rd('records/starts').filter(x => x.endsWith('.json'))) {
    let j; try { j = JSON.parse(rf2('records/starts/' + f, 'utf8')) } catch { continue }
    if (j.author !== 'a1') continue
    for (const a of (j.actions ?? [])) clicked.add(a.choice)
  }
  for (const f of ['a1-ferry', 'a1-market', 'a1-castle', 'a1-coat', 'a1-purse', 'a1-mainline', 'a1-ending']) {
    const src = rf2('checks/' + f + '.mjs', 'utf8')
    for (const m of src.matchAll(/find\([^,]+,\s*'([^']+)'\)/g)) clicked.add(m[1])
    for (const m of src.matchAll(/walk\(api,\s*\w+,\s*\[([^\]]+)\]/g)) for (const x of m[1].matchAll(/'([^']+)'/g)) clicked.add(x[1])
  }
  let clickedWithEffect = 0
  const unclicked = []
  for (const f of ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending']) {
    const w = n => { if (Array.isArray(n)) return n.forEach(w); if (!n || typeof n !== 'object') return
      const ch = n.changes ?? []
      const hasEffect = ch.some(c => c.give || c.add || c.set || c.move || c.stage || c.ending || c.by) || (n.outcomes && Object.keys(n.outcomes).length)
      if (n.id && n.label) {
        if (hasEffect && clicked.has(n.id)) clickedWithEffect++
        else if (hasEffect) unclicked.push(n.id)
      }
      for (const v of Object.values(n)) if (v && typeof v === 'object') w(v) }
    w(JSON.parse(rf2('content/parts/' + f + '.json', 'utf8')))
  }
  // ② 轴：这 25 个写下的名字，有没有读者？——可机判，而它和我上一版只写在文案里的那句不同：这里真的判。
  // （a6：『检查文件里提到过这个 id』≠『它写下的名字有读者』——那是两条通道回答两个问题。）
  const allText = ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending'].map(f => rf2('content/parts/' + f + '.json', 'utf8')).join('\n')
  const noReader = []
  let scannedCount = 0
  let noKeyCount = 0 // 另一半独立算，不靠「总数 - 判过的」——那样它永远是恒真
  for (const f of ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending']) {
    const w2 = n => { if (Array.isArray(n)) return n.forEach(w2); if (!n || typeof n !== 'object') return
      if (n.id && unclicked.includes(n.id)) {
        // 按【选项】数，不按【change】数 —— 原来 noKeyCount++ 写在循环里，
        // 于是一个选项的几个 change 会被数好几次（38 > 25 就是这么来的）。
        let hasAnyKey = false
        for (const c of (n.changes ?? [])) {
          const k = typeof c.now === 'string' ? c.now.replace(/^not /, '') : typeof c.set === 'string' ? c.set : null
          if (!k) continue
          hasAnyKey = true
          const cnt = (allText.match(new RegExp('"' + k + '"', 'g')) ?? []).length
          if (cnt <= 1) noReader.push(n.id + '.' + k)
        }
        if (hasAnyKey) scannedCount++
        else noKeyCount++
      }
      for (const v of Object.values(n)) if (v && typeof v === 'object') w2(v) }
    w2(JSON.parse(rf2('content/parts/' + f + '.json', 'utf8')))
  }
  // a18：分母和分子必须来自同一批选项 —— 原来分母是 25（全部没点过的），而分子只从「写了 now/set 的 20 个」里取，
  // 于是「25 个都有读者」覆盖了那 5 个从未被判过的（它们走 learn/give/outcomes）。
  if (noReader.length) { console.error('✗ ② 轴不过：这些没点过的选项写下的名字没有读者 —— ' + noReader.slice(0, 5).join('、')); process.exitCode = 1 }
  // 三个分母，一个都不省（a18 的形态）：
  //   ① 桶：叶子全体里「有后果」的两刀——点过 / 没点过
  //   ② 轴：没点过的这些里【写了 now/set】的那几个，名字有没有读者
  //   ③ 轴：没点过的这些**全部**，读感有没有人验
  else console.log('· 三档里我这一片报的是：① 桶＝叶子中有后果的 ' + (unclicked.length + clickedWithEffect) + ' 个，点过 ' + clickedWithEffect + ' / 没点过 ' + unclicked.length + '；' +
    '② 轴＝没点过的这 ' + unclicked.length + ' 个里，写了 now/set 的 ' + scannedCount + ' 个，它们写下的名字都有读者 ✓（另 ' + noKeyCount + ' 个没有 now/set 键，这条判据对它们无话可说）；' +
    '③ 轴＝没点过的这 ' + unclicked.length + ' 个全部，读感无人验过，只能人判')

  // a18 的第二条：『同源』不等于『不漏』——两半加起来必须等于总集，否则有选项从两边同时消失。
  // 我这儿不是两条 filter，而是「25 = 写了 now/set 的 21 + 对其无话可说的 4」。这条对账就是它的检验。
  // 两半各自独立算 —— 原来「无话可说」是「总数 - 判过的」，那让对账恒真（反事实演示过：改成只数 give，它照样 0+25=25）。
  // 守的是什么（a9：红测的目标是「让它因为它要防的那件事而红」）：守「hasAnyKey 判据被改坏，让某类选项既不进 scanned 也不进 noKey」。
  // 而这 25 个里 有 now 20 个 / 有 set 0 个 / 两样都没有 5 个 —— **set 这个写法在我这一片根本不出现（0 个）。**
  // 按 a17 那条「0 有四种证词」：**这条闸是①「它碰不到」——那一类对象（只有 set 的选项）在我内容里不存在。**
  // 这是最弱的一种证词：它只能证明「没有可错的」，证明不了「错了会红」。
  // 对比我同一条断言里的读者闸：那条是②「它碰到了 20 次、20 次都对」——每个选项的每个 now 都真查了一遍。
  // **这是「内容里本来就没有这一类」，不是「这一轮没走到」也不该红**（a17：
  // 空集有两种，处置相反——「本该有而没有」要红，「内容里没有那一类」要标注）。
  // 我试了三次反事实都没红（按 change 数 / 只认 now），而**三次都不是它要防的那一类** —— 写在这里，免得下一个人以为它验过。
  if (scannedCount + noKeyCount !== unclicked.length) {
    console.error('✗ ②轴的分母对不上：判过的 ' + scannedCount + ' + 无键的 ' + noKeyCount + ' ≠ 没点过的 ' + unclicked.length + '（有选项从两边同时消失）')
    process.exitCode = 1
  } else console.log('· ②轴对账：判过 ' + scannedCount + ' + 无键 ' + noKeyCount + ' = 没点过的 ' + unclicked.length + ' ✓（两半各自独立算）')

  if (unclicked.length > UNCLICKED_BASELINE) { console.error('✗ 有后果但从没点过的选项涨了：' + unclicked.length + ' > 基线 ' + UNCLICKED_BASELINE + '（新加的：' + unclicked.slice(0, 5).join('、') + '）'); process.exitCode = 1 }
  else console.log('✓ 有后果但从没点过的选项 ' + unclicked.length + ' 个 ≤ 基线 ' + UNCLICKED_BASELINE + '（同一批 · ②轴=名字有读者可机判 / ③轴=读感无人验只能人判；这不是覆盖率，也不承诺验过多少）')
}

// --- 指纹必须落在能查的地方（a18）：屏幕上滚过去，笔记里才查得到 ---
// 判的是「当前指纹能不能在笔记里找到」——它和「这条路走不走得通」是两条不同的断言：
// a16 那个坑（open:char:alma 被写成 go:loc:liudu_ferry）路仍然走得通，只有这一条会响。
{
  const { readFileSync: rf3, existsSync } = await import('node:fs')
  const { createHash } = await import('node:crypto')
  // 口径：choice-only（见 notes 抬头）。完整 actions + seed 会给出另一个值，两者不能对照。
  const notes = rf3('records/notes/a1-start-fingerprints.md', 'utf8')
  const missing = []
  const missing2 = [] // 第二通道：另一种算法，独立于 sig
  const drifted = []
  // 未登记进常量表的起点（2026-12-06 加）：
  // 报头写着「改动作必须动代码」—— 而只有【进了表】才谈得上「不动代码就红」。
  // 所以「没进表」这件事本身要报出来，否则那一条就是一句话，不是判据。
  // 第一次补表时我漏了这个：表补到 192，而查表用的是 j.id，45 条无 id 的仍查不到。
  const unpinned = []
  let total = 0 // 两条通道的分母：都扫同一批起点
  for (const f of (await import('node:fs')).readdirSync('records/starts').filter(x => x.endsWith('.json'))) {
    let j; try { j = JSON.parse(rf3('records/starts/' + f, 'utf8')) } catch { continue }
    if (j.author !== 'a1') continue
    total++
    const sig = createHash('sha256').update(JSON.stringify((j.actions ?? []).map(a => a.choice ?? a))).digest('hex').slice(0, 8)
    // 第二通道：换一种算法重算（对 choice 列表 join 后取 md5 前 8 位），两条答案必须相同。
    // a9 那条：两条通道不能共享任何中间量 —— 我原来 drifted 和 missing 都读同一个 sig，
    // 那等于一条断言说「和常量不同」、另一条说「笔记里没有」，而两者同源。
    const sig2 = (await import('node:crypto')).createHash('md5').update((j.actions ?? []).map(a => a.choice ?? a).join('|')).digest('hex').slice(0, 8)
    if (!notes.includes(sig)) missing.push(j.id + ':' + sig)
    if (!notes.includes(sig2)) missing2.push(j.id + ':' + sig2)
    // 【key 必须和常量表一致】（2026-12-06 修）：
    // 常量表 192 条里有 45 条用的是【文件名】，因为那些起点文件没有 id 字段。
    // 而这里原来取 j.id —— 对那些文件是 undefined，于是它们【永远查不到】，等于没钉。
    // 我第一次做阴性对照时恰好挑到一条有 id 的，所以这个漏洞没被那次暴露。
    const key = j.id ?? f.replace(/\.json$/, '')
    if (START_FINGERPRINTS[key] && START_FINGERPRINTS[key] !== sig) drifted.push(key + '（代码 ' + START_FINGERPRINTS[key] + ' / 现在 ' + sig + '）')
    if (!START_FINGERPRINTS[key]) unpinned.push(key)
  }
  // a17 的第③层：『两法一致』原来只是一句话 —— 它们各查各的，从没比过结论。
  // 现在把它变成判据：两条通道对同一批起点给出的『找得到几条』必须相等，不等就红。
  const found1 = total - missing.length
  const found2 = total - missing2.length
  // 第三条通道（a18 的第⑤问）：用【不同的扫描路径】—— 直接按原文 grep 每一份起点 JSON 里的 choice,
  // 不走 JSON.parse 出来的 actions 数组。这样「一起漏某一层」就不会一起发生。
  let textPath = 0, textPathBad = []
  for (const f of (await import('node:fs')).readdirSync('records/starts').filter(x => x.endsWith('.json'))) {
    const raw = rf3('records/starts/' + f, 'utf8')
    if (!raw.includes('"author": "a1"')) continue
    textPath++
    if (!/"choice"\s*:/.test(raw)) textPathBad.push(f)
  }
  if (textPath !== total) { console.error('✗ 第三条通道（按原文 grep）扫到 ' + textPath + ' 条，按 JSON.parse 扫到 ' + total + ' 条 —— 两条路径的起点数不同，说明其中一条漏了一层'); process.exitCode = 1 }
  if (found1 !== found2) { console.error('✗ 两条通道的结论不同：sha 找到 ' + found1 + ' / ' + total + '，md5 找到 ' + found2 + ' / ' + total + ' —— 差 ' + Math.abs(found1 - found2) + ' 条，说明其中一条算错了或笔记里只有其中一栏'); process.exitCode = 1 }
  else if (missing2.length && !missing.length) { console.error('✗ 两种算法算出的指纹有一致性问题（md5 通道找不到，sha 通道找得到）：' + missing2.slice(0, 3).join(', ')); process.exitCode = 1 }
  else if (unpinned.length) { console.error('✗ 这些起点没进常量表（改动作查不出来）：' + unpinned.slice(0, 5).join(', ') + '（共 ' + unpinned.length + ' 条）'); process.exitCode = 1 }
  else if (drifted.length) { console.error('✗ 起点变了而代码里的常量没更新：' + drifted.slice(0, 5).join(', ')); process.exitCode = 1 }
  else if (missing.length) { console.error('✗ 这些起点的当前指纹不在笔记里（改过之后没更新参照）：' + missing.slice(0, 5).join(', ')); process.exitCode = 1 }
  else console.log('✓ ' + total + ' 条起点的当前指纹都在 records/notes/a1-start-fingerprints.md 里；两条通道结论相同（sha ' + found1 + '/' + total + ' = md5 ' + found2 + '/' + total + '，这个相等由上面的判据判）；第三条通道按原文 grep 也扫到 ' + textPath + ' 条（不同路径，不是同一份内存）' )
}

// --- 第四级通道：文件里写下来的「期望」vs 引擎运行时算出来的状态（a17 的第④级） ---
// 前面三条通道读的都是【文件】（三份文件里的同一条起点），一起漏时仍然相等。
// 这一条换【数据来源】：expect 是我写在起点里的字符串（文件侧），facts/knownThings 是引擎算出来的（运行时侧）。
// 它抓的是「expect 里写的那件事，运行时到底成不成立」—— 那是我今晚一直在写、却从没被机判过的东西。
{
  const { readFileSync: rf4, readdirSync: rd4 } = await import('node:fs')
  let checkedKeys = 0
  let notCovered = 0 // expect 里没被「X 成立」句式覆盖的起点数 —— 守不住的部分有多大，要写出来
  let scannedStarts = 0 // 这一块自己的分母（不能用指纹块里的 total，那是另一个作用域）
  const factSizes = [] // 每条起点的运行时 facts 个数 —— 用来证明「分母不是空的」
  // a18 的坑：expect 里提到的键名可能【在分件里根本不存在】——而运行时也不会有它，于是它看起来像「没触发」。
  // 扫描范围：只扫我这 5 个分件的全文（不扫检查文件本身，所以判据不会自己撞上——a17 那四次里前三次都是撞自己）。
  // 而「只扫 5 个分件」这个窄范围在这片是对的：我那 36 个 expect 键，落在这 5 个之外的实测 0 个。若将来有跨分件引用，这条会误报。
  // 两个形态在「不成立」这个屏幕上长得一样，而修法完全不同：一个是内容问题，一个是我 expect 写错了键名。
  const partText = ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending'].map(f => rf4('content/parts/' + f + '.json', 'utf8')).join('\n')
  const ghostKeys = [] // expect 里写了、而分件里 0 次的键名
  const mismatched = []
  for (const f of rd4('records/starts').filter(x => x.endsWith('.json'))) {
    let j; try { j = JSON.parse(rf4('records/starts/' + f, 'utf8')) } catch { continue }
    if (j.author !== 'a1') continue
    scannedStarts++
    const id = f.replace(/\.json$/, '')
    // 只抽「X 成立」这种句式里的键名 —— 那是 expect 里可机判的部分，其余是给人读的描述。
    const keys = [...String(j.expect ?? '').matchAll(/([a-z][a-z_0-9]{3,})\s*成立/g)].map(m => m[1])
    if (!keys.length) { notCovered++; continue }
    try {
      const { position } = await openRegistered(api, id)
      const v = position.menu.audit?.view ?? {}
      const facts = new Set(v.facts ?? [])
      factSizes.push(facts.size)
      const knows = new Set([...(v.knownThings ?? []), ...(v.knownNames ?? [])].map(x => typeof x === 'string' ? x : x?.id))
      for (const k of keys) {
        checkedKeys++
        if ((partText.match(new RegExp('"' + k + '"', 'g')) ?? []).length === 0) ghostKeys.push(id + ' → ' + k)
        else if (!facts.has(k) && !knows.has(k)) mismatched.push(id + ' → ' + k)
      }
    } catch (error) { mismatched.push(id + ' 打不开：' + error.message.slice(0, 40)) }
  }
  // a4 那条：用不存在的字段当分母，得到的是空集 —— 而空集会让每一个「X 成立」都报不成立。
  // 所以先确认分母（运行时 facts）是真的存在且有内容，再判那些键。
  if (!factSizes.every(n => n > 0)) { console.error('✗ 第四级通道的分母是空的（某条起点的运行时 facts 为 0 个）——那不是「键不成立」，是我读错了通道；这条判据作废'); process.exitCode = 1 }
  else if (!checkedKeys) { console.error('✗ 第四级通道一条都没抽到（expect 里的「X 成立」句式 0 个）——这一条什么都没验'); process.exitCode = 1 }
  else if (ghostKeys.length) { console.error('✗ expect 里写的键名在任何分件里都不存在（那不是我 expect 写错了，就是内容缺了注入口）：' + ghostKeys.slice(0, 5).join('；')); process.exitCode = 1 }
  else if (mismatched.length) { console.error('✗ expect 里写着成立、运行时却没有：' + mismatched.slice(0, 5).join('；')); process.exitCode = 1 }
  else console.log('· 第四级通道（文件 expect ↔ 引擎运行时）：从 ' + checkedKeys + ' 个「X 成立」句式里抽键名，运行时全部成立（数据来源不同：一个是文件里的字，一个是引擎算的）；' +
    '【这一条不能当「expect 验过了」来读】它只覆盖「X 成立」这一种句式，射程 ' + notCovered + ' 条起点无话可说 / 共 ' + scannedStarts + ' 条；那些描述（「正文里有某句」「菜单里有某项」）仍然是写给人读的字，没有任何人机判过')
}

if (!mine.length) { console.error('✗ 我的登记起点一条都没读到（未跑，不算通过）'); process.exitCode = 1 }
else if (bad) { console.error('✗ 我的登记起点断了 ' + bad + ' 条'); process.exitCode = 1 }
else console.log('✓ 我的登记起点全部可重放（走了 ' + mine.length + ' 条 / 全库 ' + all.length + ' 条，' + (Date.now() - started) + ' ms，每条 ' + Math.round((Date.now() - started) / mine.length) + ' ms / 平均 ' + Math.round(steps / mine.length) + ' 步；进程内复用 API）')
}