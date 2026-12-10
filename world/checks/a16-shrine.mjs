/*
 * 雨神庙（a16）。三件事：
 *   1) 三个收场各由哪一个选择造成；带判定的只写在成了的那几档（a9-23）。
 *   2) 守夜那十六拍：**每一拍正文各不相同**，而且**每一拍至少有一个变化物**
 *      （灯芯 / 梁上的水 / 雨声 / 火色 / 他说的话之一）。这条是 r1/r2 两轮
 *      「等月亮连点十五次同一句」那件事的预防。
 *   3) 留白守卫：庙里不许出现契约条款、国王、戒指、埃德、王后、塞维尔、老鸦。
 *
 * 用法：node checks/a16-shrine.mjs
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
// 自检开关（a9 反事实第 5 条）：--selfcheck 时故意让一条必然失败的断言跑出来，
// 确认「红真的能到眼前」。不加这个开关，跑出来的「全绿」就不完全可信。
const selfCheck = process.argv.includes('--selfcheck')
import { openGame, openPosition, choose } from './kit/index.mjs'

// 自锚①（a13/a9-⑨）：写在**文件开头**——截断砍的是尾部，写在末尾的锚正好是被砍掉的那一段。
// 注释里只留理由，不留会变的数字（a9-⑨）：常量改了就过期的那些数，只在运行时打出来。
// 理由：余量必须小于「最小的可砍单元」。本文件末尾最短的一节是「收尾统计」，
// 所以下限取「真实行数 − 5」，每次改完内容要跟着挪 FLOOR。
// 只报数字，不下「没被截断」这种肯定句——那会是一行明确而可能错误的安全声明。
// 全文件只此一份（a21）：数 readFileSync(new URL(import.meta.url))，别数 grep 自锚。
// 断言记数器提前到这里：自锚要在文件**最早**执行（截断一旦发生，越早发现越好），
// 而它又想用同一套 ok/fail 输出，所以先把它们定义好。
let bad = 0
let assertions = 0
const ok = text => { assertions++; console.log('✓ ' + text) }
const fail = text => { assertions++; bad++; console.log('✗ ' + text) }

const FLOOR = 563
{
  const lines = readFileSync(new URL(import.meta.url), 'utf8').split('\n')
  const own = lines.length
  const bytes = Buffer.byteLength(lines.join('\n'), 'utf8')
  // 最小可砍单元：**自己量**，不靠人记（a9 自锚最终版 / a6 的解法）。
  // 分节 = 顶格的注释行或顶格的关键字行；**间隙 ≥ 3 才算一节**（a11：标题紧挨标题是排版不是节，
  // 不这样写 minGap 会小到 2，锚在完好文件上天天喊失效）。
  const marks = []
  lines.forEach((line, index) => { if (/^(\/\/ [^ ]|const |let |\{|if \(|for \(|\}|[a-z]+\.)/.test(line)) marks.push(index + 1) })
  const gaps = []
  for (let i = 1; i < marks.length; i++) { const gap = marks[i] - marks[i - 1]; if (gap >= 3) gaps.push(gap) }
  // a9-151 更正：不「留一格」——a8 撤回了他那条，真因是他探针里多写了一个换行。
  // minGap 就是标题间距；验证只有一种办法：真删一节，看它红不红。
  // a1 那条：**「写之前验」要验的是「那个数字在合法域里」，不只是「它是数字」。**
  // Math.min(...[]) = Infinity —— 那是一个合法数字，而它不在「行数下限」这个域里。
  // 若 minGap 成了 Infinity，"margin >= minGap" 永远 false → 锚形同虚设，而检查仍绿。
  // 我这行本来就有 gaps.length 短路（碰巧避开），但**碰巧不是设计**，所以显式验域。
  const minGap = gaps.length ? Math.min(...gaps) : 3
  if (!Number.isFinite(minGap) || minGap < 1) {
    fail('自锚①的「最小一节」不在合法域里：' + minGap + '（应是不小于 1 的有限数）——锚此刻什么都守不住')
  }
  const margin = own - FLOOR
  console.log('自锚①：本文件 ' + own + ' 行 / ' + bytes + ' 字节；下限 ' + FLOOR + ' 行')
  if (own < FLOOR) {
    console.error('✗ 自锚①：' + own + ' 行 < 下限 ' + FLOOR + '——可能被截断过，检查未必完整')
    process.exit(1)
  }
  if (margin >= minGap) {
    // 锚自己看着自己：余量一旦 >= 最小可砍单元，这个锚就形同虚设——报出建议值，不用人去数。
    fail('自锚①已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + '——请把下限提到 ' + (own - Math.max(1, minGap - 1)))
  } else {
    ok('锚仍有效：余量 ' + margin + ' 行 < 最小的一节 ' + minGap + ' 行（行数增长不用调阈值，这条会自己看着）')
  }
}

// 三问的判定抽成纯函数（a1 那条）：**同一个函数既被生产代码调用、又被自测调用**——
// 否则「自测通过」只意味着「我另写的那段判断为真」，不意味着生产路径是对的。
function judgeClosures(frozen, idToFact, lastFact) {
  const undeclared = frozen.filter(id => !idToFact.has(id))
  const mapped = frozen.map(id => idToFact.get(id) ?? id)
  const missing = mapped.filter(fact => !lastFact.includes(fact))
  const bridged = mapped.filter(fact => lastFact.includes(fact))
  if (undeclared.length) return { verdict: '子集', detail: undeclared.join('、') }
  if (!bridged.length) return { verdict: '重合', detail: '一个都对不上' }
  if (missing.length) return { verdict: '包含', detail: missing.join('、') }
  return { verdict: '全过', detail: '' }
}

// 开关式自测（a2 的形态，a9 定版）：**默认关**，只有显式打开时才跑。
// 为什么需要它：索引对账的「子集 / 包含」两支，真内容里造不出来——而要造就得改
// records/branch-proofs.json，那是别人在刷的文件（今天已被覆盖过一次）。
// a20 那两条必须打出来：没有这两个布尔值，绿的意思是「我的工具没生效」，不是「我的代码是对的」。
if (process.env.A16_SELFTEST === '1') {
  const ID_TO_FACT = new Map([['shrine_lamp_out', 'shrine_lamp_out'], ['shrine_lamp_kept', 'shrine_lamp_kept'], ['shrine_told', 'shrine_told']])
  const LAST_FACT = ['shrine_lamp_kept']
  const judge = frozen => judgeClosures(frozen, ID_TO_FACT, LAST_FACT).verdict
  const needle = 'a16_selftest_missing_id'
  const injected = ['shrine_lamp_kept', needle]
  console.log('自测：注入的假 id 在块声明里吗? ' + ID_TO_FACT.has(needle))
  console.log('自测：子集判定真的红了吗?     ' + (judge(injected) === '子集'))
  console.log('自测：真值的判定是「全过」吗?  ' + (judge(['shrine_lamp_kept']) === '全过'))
  if (judge(injected) !== '子集') fail('自测失败：注入假 id 后子集判定没红（这一支等于没写）')
  else if (judge(['shrine_lamp_kept']) !== '全过') fail('自测失败：真值被判成红了')
  else ok('自测（开关式）：子集分支对假 id 会红、对真值不误红')
}

// 纯结构断言（a11 报的那类「枚举值拼错」）：所有 compare.op 必须在引擎支持的那六个里。
// 这类错「载入期过、运行期炸」——因为 model.mjs 的静态校验只在审计路径上跑，
// 而运行期直接 comparisons[op](...)（没有 own() 保护），拼错就 is not a function。
{
  const LEGAL_OPS = ['<', '<=', '>', '>=', '=', '!=']
  const seen = new Set()
  const bad = []
  const walk = node => {
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (!node || typeof node !== 'object') return
    if (typeof node.op === 'string') {
      seen.add(node.op)
      if (!LEGAL_OPS.includes(node.op)) bad.push(node.op)
    }
    for (const value of Object.values(node)) walk(value)
  }
  // 挪到 openGame 之前以后 content 还没取到，改成直接读自己的分件（这也是「op 拼错会先把路线跑炸」的修法）
  const own = JSON.parse(readFileSync(new URL('../content/parts/a16-shrine.json', import.meta.url), 'utf8'))
  walk(own)
  if (bad.length) {
    fail('compare.op 出现了引擎不认的拼法：' + [...new Set(bad)].join('、') + '（合法：' + LEGAL_OPS.join(' ') + '）')
    // 这类错会让后面的每条路线在运行期抛 "is not a function"——报完必须停，
    // 否则后面先崩，这条断言等于没写（a11：同一个字段两条代码路径，一条有校验一条没有）。
    process.exit(1)
  }
  // 覆盖面（a9/a17）：本闸覆盖到第几层要说清——它只数本片所有出现过 op 的节点，
  // 不判断「这个 compare 该不该存在」，也不覆盖别的分件。
  else ok('compare.op 全部合法（本片用到：' + [...seen].join(' ') + '；合法枚举：' + LEGAL_OPS.join(' ') + '；覆盖面：本分件全部含 op 的节点，不含他片）')
}

// 建 API 与第一次 openPosition 都在任何 try 之外（a9）：载入坏了会原样抛出、指向 api.mjs / data.mjs，
// 而不是被 catch 成「我的某条路线断了」——后者会让人去改自己的内容。
const api = await openGame()

const textOf = step => [step.text, step.saidText, ...(step.replies ?? []).map(r => r.text)].filter(Boolean).join('\n')

// 新开局跑得起来就够了；具体走法在起点里
if (selfCheck) fail('自检：这一条必然失败，用来确认红能出现在输出里')
const start = await openPosition(api, 1)
if (!start.menu.choices.length) fail('开局没有可选项')
else ok('开局可玩（' + start.menu.choices.length + ' 项）')

// 直接检查数据面：守夜十六拍
const content = await api.content()
const keeperMenu = content.menus.find(m => m.id === 'menu:shrine_keeper')
const holder = keeperMenu.options.find(o => o.id === 'keep_the_vigil')
if (!holder) fail('庙祝菜单里没有「守着这盏灯」那一项')
else if (!Array.isArray(holder.options)) fail('「守着这盏灯」有那一项，但没有十六拍子菜单（holder.options 不是数组）')
else {
  const beats = holder.options.filter(o => /^watch_\d+$/.test(o.id))
  if (beats.length !== 16) fail('守夜只有 ' + beats.length + ' 拍（应当 16）')
  else ok('守夜十六拍都在')
  const texts = beats.map(o => o.text)
  if (new Set(texts).size !== texts.length) fail('守夜十六拍里有完全相同的正文')
  else ok('守夜十六拍正文互不相同')
  const markers = [/灯芯/, /梁上/, /水/, /雨/, /火/, /油/, /黑/, /天/]
  const weak = beats.filter(o => !markers.some(r => r.test(o.text)))
  if (weak.length) fail('这些拍没有任何变化物：' + weak.map(o => o.id).join(','))
  else ok('每一拍都有变化物（灯芯／梁上的水／雨声／火色之一）')
  if (!beats[15].changes?.some(c => c.now === 'shrine_lamp_kept')) fail('第十六拍没有写 shrine_lamp_kept')
  else ok('第十六拍写出守到的收场')
}

// 判定的三档正文（a8 的现场：正文可以只写在 outcomes[].text 里，顶层没有 text——
// 而任何只扫顶层 text 的断言会把它们整段排除在分母之外，且不会红）。
// 全库 72 处带 check 的选项，61 处只有 outcomes[].text。所以这里必须显式读 outcomes。
{
  const withCheck = []
  const walkOptions = options => {
    for (const option of options ?? []) {
      if (option.check && option.outcomes) withCheck.push(option)
      if (Array.isArray(option.options)) walkOptions(option.options)
    }
  }
  // **只扫我这片的五个菜单**（a11：可判对象在别人分件里的断言，不该放进自己的检查——
  // 第一版我扫了整个 content，立刻报出 a15-weir 的 break_weir，那是别人的东西）。
  const MINE_MENUS = ['menu:rain_shrine', 'menu:shrine_keeper', 'menu:shrine_lamp', 'menu:shrine_slab', 'menu:shrine_trough']
  for (const menu of (content.menus ?? []).filter(row => MINE_MENUS.includes(row.id))) walkOptions(menu.options)
  if (!withCheck.length) fail('未跑：本片一处带判定的选项都没有（不判「合格」，只报「没扫」）')
  else {
    const problems = []
    for (const option of withCheck) {
      const kinds = ['success', 'partial', 'failure'].filter(kind => option.outcomes[kind])
      if (!kinds.length) { problems.push(option.id + ' 没有 success/partial/failure 任何一档'); continue }
      for (const kind of kinds) {
        const body = option.outcomes[kind].text
        if (typeof body !== 'string' || !body.trim()) problems.push(option.id + ' 的 ' + kind + ' 档没有正文（正文只写在顶层 text 里也不行：玩家读到的是这一档那句）')
      }
      // 三档正文不能两两相同（同一件事写三遍）
      const bodies = kinds.map(kind => String(option.outcomes[kind].text ?? '').trim()).filter(Boolean)
      if (new Set(bodies).size !== bodies.length) problems.push(option.id + ' 的三档正文有完全相同的')
    }
    if (problems.length) fail('判定项的正文有问题：' + problems.join('；'))
    else ok('判定的每一档都有正文、且三档互不相同（' + withCheck.length + ' 处带判定的选项，正文从 outcomes 里读）')
  }
}

// 三条收场互斥（r1-a3 的教训：收场选项的 shown_when 要排除另外两个收场）
const keeperOptions = new Map(keeperMenu.options.map(o => [o.id, o]))
const excl = [
  ['carry_words', ['shrine_lamp_out', 'shrine_lamp_kept']],
  ['blow_lamp', ['shrine_told']],
  ['agree_vigil', ['shrine_told']],
  ['keep_the_vigil', ['shrine_told']],
  ['promise_again', ['shrine_told']],
]
const notExcluded = []
const factsOf = (option) => JSON.stringify(option.shown_when ?? {})
for (const [id, others] of excl) {
  const option = keeperOptions.get(id)
  if (!option) { notExcluded.push(id + '（不存在）'); continue }
  const text = factsOf(option)
  for (const fact of others) if (!text.includes('"not":{"fact":"' + fact + '"') && !text.includes('"not": {"fact": "' + fact + '"')) notExcluded.push(id + ' 没有排除 ' + fact)
}
if (notExcluded.length) fail('收场不互斥：' + notExcluded.join('；'))
else ok('三条收场互斥（带走碑文与吹灭／守到两两排除）')

// 三个收场各有人写
const closures = content.blocks.find(b => b.id === 'branch:rain_shrine').closures
for (const closure of closures) {
  const writers = []
  const scan = (node, block) => {
    if (Array.isArray(node)) { node.forEach(x => scan(x, block)); return }
    if (!node || typeof node !== 'object') return
    for (const [k, v] of Object.entries(node)) {
      if (k === 'now' && v === closure.fact) writers.push(block)
      scan(v, node.block ?? block)
    }
  }
  scan(content.menus, undefined)
  scan(content.events, undefined)
  if (writers.some(b => b === 'branch:rain_shrine')) ok('收场 ' + closure.id + ' 有写入者')
  else fail('收场 ' + closure.id + ' 没有挂在 branch:rain_shrine 的写入者')
}

// 留白守卫（**候选器，不算进结论**，2026-11-30 第③档实测降级）
// **覆盖面 = 字段 × 容器，是乘积**（a9/a22）：
//   容器 62/69 ≈ 90%（扫五个菜单的选项；不扫实体的 openLabel、不扫事件的 text）
//   字段 2/4 = 50%（扫 text + saidText；不扫 label、openLabel）
//   → 合起来 ≈ 45%。**这就是「一个看起来扫了全片的守卫」的实际覆盖率。**
// 它已降成候选、不算结论；这两个数留在这里当标本：别看「扫了全片」四个字，要算乘积。
// 它是判词的，而容器是「我这五个菜单的全部正文」——容器比意图大。
// 第③档正控（正文同时含：十年/老鸦/小禾/戒指，全是合法用法）→ 四个全误报。
// 所以：它报的必须人看；它不报**不能**当「庙里没泄漏」的证明。
// 真正的保证在正文本身（留白七项），不在这条 grep。
const forbidden = ['一人之睡', '十年', '以睡换雨', '埃德', '王后', '塞维尔', '老鸦', '小禾', '戒指']
const textsOf = []
const collect = node => {
  if (Array.isArray(node)) { node.forEach(collect); return }
  if (!node || typeof node !== 'object') return
  if (typeof node.text === 'string') textsOf.push(node.text)
  if (typeof node.saidText === 'string') textsOf.push(node.saidText)
  for (const v of Object.values(node)) collect(v)
}
const place = (content.menus ?? []).filter(m => String(m.id).startsWith('menu:shrine') || m.id === 'menu:rain_shrine')
collect(place)
// a9：「N = 0 不算通过，要显式报未跑」——这支守卫最危险的不是误报，是
// 「按菜单名筛出来 0 个」时它照样输出「干净」。所以先判「扫到了东西没有」。
const hits = forbidden.filter(word => textsOf.some(t => t.includes(word)))
// a17 补充 D：**只打一行的提示，和那一行不存在，在 exit code 上一模一样。**
// 所以「留白守卫」这一项从「只打一行候选」改成**每次末行都报的一个数**（见文件末尾的 LEAK 段），
// 这里只负责算。它仍然不进 problems——判词器没有否决权，但它必须**每次都出现在屏幕上**。
const leak = {
  ran: place.length > 0 && textsOf.length > 0,
  menus: place.length,
  texts: textsOf.length,
  hits,
}
if (!leak.ran) console.log('· 留白守卫未跑：按菜单名筛出来 0 个菜单，或这些菜单里一段正文都没有（**这不是干净**）')
// 只打候选，不 fail——它分不清「禁词」与「同名的普通词」（十年=时长、老鸦=鸟、小禾=庄稼、戒指=物件）
else if (hits.length) console.log('· 候选（需人看，可能全是合法同名用法）：出现了这些字：' + hits.join('、'))
else console.log('· 候选：' + place.length + ' 个菜单、' + textsOf.length + ' 段正文里没有出现那九个字' +
  '（覆盖面：只扫 text + saidText；判据是**字面出现**，分不出禁词与同名的普通词；**这不构成「庙里没泄漏主线」的证明**）')

// 换主扫描（a9）：主线一变，我这片哪一屏该跟着变。雨神庙是全世界跟雨最近的一片——
// 「雨停了以后」必须有版本，而且必须两向成对（停之前不许在、停之后必须出现）。
{
  const toShrine = ['go:loc:liudu_ferry', 'open:char:grimm', 'back', 'go:loc:liudu_forge', 'open:char:alma', 'pull_bellows', 'back',
    'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross', 'way_shrine_in', 'open:loc:rain_shrine']
  const run = async (extra) => {
    let position = await openPosition(api, 1)
    for (const id of toShrine) {
      const option = position.menu.choices.find(row => row.id === id)
      if (!option) return { missing: id, position }
      position = await choose(api, position, option)
    }
    return { position }
  }
  const before = await run([])
  const hasBefore = before.position?.menu?.choices?.some(row => row.id === 'look_shrine_after_rain')
  if (hasBefore) fail('雨停之前，「雨停了以后再看这座庙」就已经出现了')
  else ok('雨停之前：雨停后的那一项不在')
  // 停之后：直接检查内容侧（公开接口不好造 rain_stopped，用 content 里的 shown_when 与正文）
  // 只数我这片（顺带：a9 那条「三个数」——范围、怎么找到的、分母）
  const MINE = ['menu:rain_shrine', 'menu:shrine_keeper', 'menu:shrine_lamp', 'menu:shrine_slab', 'menu:shrine_trough']
  const AFTER = () => {
    const found = []
    for (const id of MINE) {
      const menu = content.menus.find(row => row.id === id)
      for (const option of menu?.options ?? []) {
        if (JSON.stringify(option.shown_when ?? {}).includes('"rain_stopped"') && typeof option.text === 'string') found.push(option.id)
      }
    }
    return found
  }
  const after = AFTER()
  if (after.length < 2) fail('雨停了以后，我这片只有 ' + after.length + ' 项跟着变（雨神庙与世界雨情最近的几处应当都有版本）')
  else ok('雨停了以后：' + after.join('、') + ' 这些项各有一版')
}

// a9-89：可重复的等待——去掉自锁，但有断言钉住「第二次点不是同一句」
{
  const replay = async (extra) => {
    let position = await openPosition(api, 1)
    let beats = 0   // a9 第⑤格：先断「走了几拍」，再断内容——0 拍的空集合会让后面全部失去意义
    for (const id of ['go:loc:liudu_ferry', 'open:char:grimm', 'back', 'go:loc:liudu_forge', 'open:char:alma', 'pull_bellows', 'back',
      'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross', 'way_shrine_in', 'open:loc:rain_shrine', ...extra]) {
      const option = position.menu.choices.find(row => row.id === id)
      if (!option) return { missing: id, position, beats }
      if (position.record?.step) beats++
      position = await choose(api, position, option)
    }
    return { position, beats }
  }
  const first = await replay(['watch_the_leak'])
  const second = await replay(['watch_the_leak', 'watch_the_leak_2'])
  // a18：**「字段在不」和「值好不好」是两件事**——?? 会把「没有」变成「空串」，而空串会被读成「正文是空的」。
  // 所以先把「读到了结构」单独断一次，再说内容。
  if (!first.position?.record) fail('可重复的等待：第一段回放拿不到 record（是读错了地方，不是正文空）')
  else if (!second.position?.record) fail('可重复的等待：第二段回放拿不到 record（是读错了地方，不是正文空）')
  const firstText = String(first.position?.record?.text ?? '')
  const secondText = String(second.position?.record?.text ?? '')
  // 先断走法本身（a9 第⑤格）：两段回放都必须真的走过拍，否则后面全是废话
  if (!first.beats || !second.beats) fail('可重复的等待：回放走了 ' + (first.beats ?? 0) + ' / ' + (second.beats ?? 0) + ' 拍——「没读到」是废话，先查走法')
  else if (!firstText.trim() || !secondText.trim()) fail('可重复的等待：有一版读到的正文是空的（可能是读错了地方）')
  else if (firstText === secondText) fail('可重复的等待：第二次点还是同一句（自锁去掉了，内容没换）')
  else ok('可重复的等待：站一会儿第一版与第二版正文不同')
}

// 「不该在」「该在」「还不该在的时候不许在」三向成对（a11 + a14 的判据）
// 每对用同一个起点、同一屏，只差一次选择；第三向是「还没发生的时候不能有它」。
{
  const reachKeeper = ['go:loc:liudu_ferry', 'open:char:grimm', 'back', 'go:loc:liudu_forge', 'open:char:alma', 'pull_bellows', 'back',
    'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross', 'way_shrine_in', 'open:char:shrine_keeper']
  const replay = async (extra) => {
    let position = await openPosition(api, 1)
    for (const id of [...reachKeeper, ...extra]) {
      const option = position.menu.choices.find(row => row.id === id)
      if (!option) return { missing: id, menu: position }
      position = await choose(api, position, option)
    }
    return { menu: position.menu }
  }
  const has = (menu, id) => menu.choices.some(row => row.id === id)

  // 该在：进庙以后庙祝那一屏必须有招呼正文（r2-a2 的修法）
  // a9 的非空闸三件：①先验「这一拍玩家看到了什么」非空 ②再验内容 ③两条分开报
  // （我这个是「打开菜单」那一拍，它本身不产生正文；正文在菜单定义里，所以读菜单定义是对的——
  //   这也正是 a9 说的「闸要挂在你知道该谁开口的断言上」：这里开口的是庙祝，断言读的就是他的菜单正文）
  const base = await replay([])
  const keeperMenuDef = content.menus.find(m => m.id === 'menu:shrine_keeper')
  const keeperText = String(keeperMenuDef?.text ?? '')     // 兜底保留，但下一行立刻验真
  if (!keeperText.trim()) fail('庙祝那一屏没有正文（这一拍玩家看到的是空的——可能是读错了地方，不是没写）')
  else if (!/客人/.test(keeperText)) fail('庙祝那一屏有正文，但里面没有「客人」那句招呼（内容不对，不是没读到的）')
  else ok('该在：庙祝那一屏有正文，而且他先说了「客人」')

  // 不该在：还没问出规矩时，不能答应守夜
  if (has(base.menu, 'agree_vigil')) fail('不该在：还没问出「灭了要熬一夜」，就已经能答应守夜')
  else ok('还不该在：没问出规矩之前，答应守夜那项不在')

  // 该在：问出规矩以后，答应守夜出现
  const asked = await replay(['look_keeper', 'ask_pay', 'ask_lamp_rule'])
  if (!has(asked.menu, 'agree_vigil')) fail('该在：问出规矩以后，答应守夜仍然不出现')
  else ok('该在：问出规矩以后，答应守夜出现')

  // 该在／不该在：守夜与吹灯在答应之后才出现，之前不能有
  if (has(base.menu, 'keep_the_vigil')) fail('不该在：还没答应守夜，就能直接守着')
  else ok('不该在：还没答应守夜，「守着这盏灯」不出现')
}
// 重放自己名下的登记起点（a9：自己的检查绿 ≠ 别人的入口还通；按 author 过滤，不按文件名）
// a3 那条：枚举与读取之间有时窗，而「读到半份」和「我的代码抛了」在输出上一样。
// 所以这里把两件事分开报：**文件读不了**（带名字/字节/修改时间）vs **我的代码抛了**（原样抛）。
const startFiles = readdirSync('records/starts').filter(name => name.endsWith('.json'))
const unreadable = []
const allStarts = []
for (const name of startFiles) {
  const path = 'records/starts/' + name
  const raw = readFileSync(path, 'utf8')
  let row
  try { row = JSON.parse(raw) }
  catch (error) {
    // 只把「解析不了」收成数据，不当成「我的检查错了」——它可能是别人正在写
    let bytes = '?', mtime = '?'
    try { const stat = statSync(path); bytes = stat.size; mtime = stat.mtime.toISOString() } catch {}
    unreadable.push(name.slice(0, -5) + '（' + bytes + ' 字节 / 改于 ' + mtime + ' / ' + error.message.slice(0, 40) + '）')
    continue
  }
  allStarts.push({ id: name.slice(0, -5), ...row })
}
if (unreadable.length) fail('这些起点文件今天读不了（不是我的检查错了，可能是正在写）：' + unreadable.join('；'))
// 近邻判法（a3）：缺一条时，先说清「同名前缀的还有谁」——改名的修法和补文件的修法完全不同
const WANTED = ['shrine-entry', 'shrine-kept', 'shrine-lamp-out', 'shrine-vigil-left']
const haveIds = allStarts.map(row => row.id)
for (const want of WANTED) {
  if (haveIds.includes(want)) continue
  const prefix = want.split('-')[0] + '-'
  const near = haveIds.filter(id => id.startsWith(prefix))
  fail(want + ' 不在；同名前缀的还有 ' + (near.join('、') || '（一条都没有）') +
    (near.length ? ' → 先怀疑改名，不是没了' : ' → 一条都不沾边，怀疑名字写错或文件真被删'))
}
// **清单不能只靠我列**（a9 / a17 / a8 的同一句）：**「只扫我命名的那一类，本身就漏了一类」。**
// 所以反过来也要看一遍：**目录里 author 是我、而 WANTED 里没有的起点**——新建的那条会被抓到。
// （这正对着「我今天刚建的文件，越新越不在我记忆里的清单上」。）
const mineIds = allStarts.filter(row => row.author === 'a16').map(row => row.id)
const notInWanted = mineIds.filter(id => !WANTED.includes(id))
if (notInWanted.length) {
  fail('这些起点在我名下、却不在本检查的 WANTED 清单里（新建了但没登记到这条检查）：' + notInWanted.join('、'))
} else ok('WANTED 清单与我名下起点一致（' + mineIds.length + ' 条，清单与目录双向对得上）')
const mine = allStarts.filter(row => row.author === 'a16')
if (!mine.length) fail('未跑：records/starts 里没有 author 为 a16 的起点')
else {
  const broken = []
  const CLOSURES = ['shrine_lamp_out', 'shrine_lamp_kept', 'shrine_told']
  const noClosure = []
  const notBranch = []
  for (const row of mine) {
    let position = await openPosition(api, row.seed ?? 1)
    const facts = new Set()
    let lastChanges = []   // 末步那一次 choose 的 changes（字符串数组，a17）
    for (const action of row.actions ?? []) {
      const id = typeof action === 'string' ? action : action.choice
      const option = position.menu.choices.find(candidate => candidate.id === id)
      // 这一段（行号拼接）原来在两处重复；提成变量后**改一处就只有一处**（a1 那条「把长文案提成变量」）。
      const where = row.id + ' 第 ' + (row.actions.indexOf(action) + 1) + ' 步'
      if (!option) { broken.push(where + '：' + id + ' 不可选'); break }
      const want = typeof action === 'string' ? undefined : action.outcome
      // 只有「那一次 choose」才 catch（a9）；文案指向具体那一项，不写「路线断了」
      try { position = await choose(api, position, option, want) }
      catch (error) { broken.push(where + '的 ' + id + ' 取不到结果：' + error.message.slice(0, 60)); break }
      const stepChanges = position.record?.changes ?? []
      const isLastStep = action === (row.actions ?? [])[(row.actions ?? []).length - 1]
      if (isLastStep) lastChanges = stepChanges   // 末步单独存，不并入「末步前」的集合
      else for (const change of stepChanges) {
        const hit = String(change).match(/^fact:([a-z_]+) = true$/)
        if (hit) facts.add(hit[1])
      }
    }
    // a9/a20：**不能拿作者自己填的 why 当闸**——那等于让被查的人选择查不查。
    // 从内容里算：末步的 changes 里，直接写了哪个 closure 事实？
    const lastStepWrites = lastChanges
      .map(change => String(change).match(/^fact:([a-z_]+) = true$/))
      .filter(Boolean).map(match => match[1]).filter(fact => CLOSURES.includes(fact))
    // ② 末步直接写的（不是别处、不是末态恰好有）
    // ③ 末步之前它不成立（否则「早就成立」也算不合格）
    const stale = lastStepWrites.filter(fact => facts.has(fact))
    if (stale.length) noClosure.push(row.id + '（末步写的 ' + stale.join('、') + ' 在末步之前就已成立）')
    if (!lastStepWrites.length) notBranch.push(row.id)
    row.__lastClosures = lastStepWrites   // 供后面的「冻结收场」对账用
  }
  if (broken.length) fail('自己名下 ' + mine.length + ' 条起点里走不通 ' + broken.length + ' 条：' + broken.join('；'))
  // 覆盖面（a9/a17）：只重放 author 为 a16 的那几条，别人的起点一条没跑。
  else ok('自己名下 ' + mine.length + ' 条登记起点全部走通（全库 ' + allStarts.length + ' 条；覆盖面：只 a16 名下，他作者未跑）')
  // 分母写出来（a9 收口三句之一）：0 条也绿会写成 0 / 0——一个自己就说不通的数
  const branchProofs = mine.length - notBranch.length
  if (noClosure.length) fail('这些起点末步写的收场事实「末步前就已成立」，不算数：' + noClosure.join('、'))
  else ok('在末步写收场的 ' + branchProofs + ' / ' + mine.length + ' 条起点，收场都是末步那一下才成立的')
  // proofId 钉成常量（a9 定版 / a14 的反事实）：**不靠 why 字串、也不靠「内容算类别」**。
  // 「内容算类别」有个静默通道：内容一变，类别就变，类别一降判据就不查了——而它是交给审读者的那条。
  // 所以这里写死 b37 提交记录里的那三个值，并和 records/branch-proofs.json 对一遍（maintainer 能独立核）。
  const SUBMITTED = { branchId: 'b37', startId: 'shrine-entry', proofId: 'shrine-kept', blockId: 'branch:rain_shrine' }
  let registry = {}
  try { registry = JSON.parse(readFileSync('records/branch-proofs.json', 'utf8')) } catch { registry = {} }
  const registered = registry[SUBMITTED.branchId]
  if (!registered) fail('records/branch-proofs.json 里没有 ' + SUBMITTED.branchId + ' 的条目')
  else if (registered.startId !== SUBMITTED.startId || registered.proofId !== SUBMITTED.proofId || registered.blockId !== SUBMITTED.blockId) {
    fail('证明索引与提交记录不一致：索引写 ' + JSON.stringify(registered))
  } else ok('提交记录对得上证明索引（' + SUBMITTED.branchId + ' → ' + SUBMITTED.proofId + ' / ' + SUBMITTED.blockId + '）')
  if (notBranch.includes(SUBMITTED.proofId)) fail('proofId ' + SUBMITTED.proofId + ' 的末步没有直接写任何 closures 事实')
  else ok('proofId ' + SUBMITTED.proofId + ' 的末步直接写了这条支线的收场')
  // 再钉一层（maintainer 新增的 closures 数组）：末步写的收场必须是**索引里冻结的那一个**，
  // 不是「随便哪个 closure」——否则「写了收场」可能是另一条支线的。
  const frozen = Array.isArray(registered?.closures) ? registered.closures : null
  if (!frozen) fail('证明索引里 b37 缺 closures（冻结的末步证据）')
  else {
    const proofRow = mine.find(row => row.id === SUBMITTED.proofId)
    const lastFact = proofRow ? proofRow.__lastClosures ?? [] : []
    // 索引里的值是 closures[].id，不是 fact（a18）——先做 id→fact 映射再比，
    // 否则「id 与 fact 不同形」的块会拿两串不同的名字比，永远不相等（那是个只会红的假断言）。
    const block = (content.blocks ?? []).find(row => row.id === SUBMITTED.blockId)
    const idToFact = new Map((block?.closures ?? []).map(row => [row.id, row.fact ?? row.id]))
    // 子集检查（a25）：索引 closures 不必等于块的全体，但每一个都必须是块声明过的
    // a9 三问，各防一种假红/假绿：
    //   ① 包含：索引冻结的必包含「钉住那条证明写的」（不要求等于块的全部——a25 的 1≠4 假红）
    //   ② 子集：每一个都必须是这个块声明过的（否则索引可以冻结一个别处的收场）
    //   ③ 重合：映射成 fact 后与末步直接写的重合（**这一问才是正解**——a12 的负控：
    //      同块有两个收场时，「在登记里」抓不到「错成另一个」）
    // **调用和自测同一份函数**（a1）：否则自测通过只证明「我另写的那段为真」。
    const verdict = judgeClosures(frozen, idToFact, lastFact)
    if (verdict.verdict === '子集') fail('② 子集：索引冻结的 closures 不在块的声明里：' + verdict.detail)
    else if (verdict.verdict === '重合') fail('③ 重合：末步写的收场，与索引冻结的（经 id→fact）一个都对不上')
    else if (verdict.verdict === '包含') fail('① 包含：索引冻结的 ' + verdict.detail + ' 末步没写')
    else ok('④ 索引对账三问全过（' + frozen.join('、') + '：子集 ✔ 重合 ✔ 包含 ✔，经 id→fact 映射）')
  }
  if (notBranch.length) console.log('· 非支线证明起点（内容决定，不看 why）：' + notBranch.join('、'))
  // 逐条走法指纹（a3）：总数指纹只能答「整批是不是同一份」，而「某条第 N 步断了」问的是
  // 「那一条是不是同一份」。三个限定写在那一行里（a1）：哪一层 / 哪些条 / 什么范围。
  const prints = mine
    .map(row => ({ id: row.id, print: createHash('sha256').update(JSON.stringify(row.actions ?? [])).digest('hex').slice(0, 8) }))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
  // **口径必须写在能被别人读到的地方**（a9 的第七处「两列看起来是同一个东西」）——
  // 「按哪个投影算」是我选的，而换个人按 choice-only 算会得到另一个数（我这片实测：
  // 完整 actions 98ee484c / choice-only dfde1c00，**即使没有任何 outcome 字段也不同**，
  // 因为 actions 里既有裸字符串也有 {choice} 对象，两种形状的序列化不同）。
  // 所以这一行要说清三件事：算哪些字段、怎么拼、哈希几位。
  console.log('· 起点走法指纹（**口径：JSON.stringify(actions 原数组，含 {choice} 对象的写法）**；' +
    'sha256 取前 8 位；**不含 why / expect / seed**；只我这 ' + mine.length + ' 条）：' +
    prints.map(row => row.id + ':' + row.print).join('  '))
  console.log('  对不上=那条改过；指纹同而结果不同=世界变了。要核哪条就查哪个 8 位。')
  console.log('  ⚠ 另一个口径（只取 choice 字符串）会给出不同的值——两个投影不能互相对照。')
  // **两层参照**（a9 给 a1 的解，我照做）：
  //   第一层：指纹基线是写在本文件里的**常量**——改它必须动代码、而且要跑一次才会绿。
  //           它防「起点变了而我不知道」，**而它不在我会顺手改的那个文件里**。
  //   第二层：本文件还会断言那个指纹在 records/notes/ 里找得到——防「我算了但没留下」。
  // **为什么两层都要**：notes 是我会顺手改的地方，**只靠它，参照本身会被我自己污染**
  //   （a1 的现场：他在改坏之后才写笔记，于是笔记里的值也是坏的，而断言照样绿——因为它只比「有没有」）。
  const PINNED = {
    'shrine-entry': 'fd5ecd8a',
    'shrine-kept': '7a368772',
    'shrine-lamp-out': '9f56a52c',
    'shrine-vigil-left': '98ee484c',
  }
  const drifted = prints.filter(row => PINNED[row.id] !== row.print)
  if (drifted.length) {
    fail('起点走法与写死的基线不一致（改了起点就要同时改这里，并在 notes 里留参照）：' +
      drifted.map(row => row.id + ' 基线 ' + PINNED[row.id] + ' 实际 ' + row.print).join('、'))
  } else ok('起点走法与写死的基线一致（' + prints.length + ' 条，第一层参照在代码里）')
  // 第二层（a18）：指纹必须留在能查的地方——只打在屏幕上不算，屏幕是滚过去的。
  let noteText = ''
  try { noteText = readFileSync('records/notes/a16-判据收口.md', 'utf8') } catch { noteText = '' }
  if (!noteText) fail('未跑：读不到 records/notes/a16-判据收口.md（指纹没有可查的参照）')
  else {
    const missing = prints.filter(row => !noteText.includes(row.print))
    if (missing.length) {
      fail('这些起点的当前指纹在笔记里找不到参照（改了起点却没更新笔记，或笔记里的旧值已过期）：' +
        missing.map(row => row.id + ':' + row.print).join('、'))
    } else ok('起点指纹都能在笔记里查到参照（' + prints.length + ' 条）')
  }
}
true
const routes = 4 // 四条登记起点：shrine-entry / shrine-kept / shrine-lamp-out / shrine-vigil-left
// 末行（a17）：**「通过」这个词必须按 bad 切**，而且两边都带「通过 X · 失败 Y」的分母——
// 词是写死的、数是活的，而人读的是词。所以这句话在失败时不能说「通过」。
console.log(bad
  ? '雨神庙检查未通过：' + bad + ' 处不过（断言 ' + assertions + ' 次：通过 ' + (assertions - bad) + ' · 失败 ' + bad + '）'
  : '雨神庙检查通过：入口、守夜十六拍、三收场写入者、自己名下起点全部走通（断言 ' + assertions + ' 次：通过 ' + assertions + ' · 失败 0）')
// a17 补充 D：留白守卫**每次都报一个数**，而不是「命中才打一行」——
// 命中与不命中在 exit code 上一模一样，所以它必须每次都出现在屏幕上，否则人无法判断它跑没跑。
// 三件事必须在一行里（a8）：**扫了什么、按什么判、命中几个**。
// 缺「按什么判」时，下一个读它的人得去翻代码才知道「命中」是什么意思。
console.log('· 留白守卫（候选器，不计入断言数、不影响 exit code）：' +
  (leak.ran
    ? '扫了 ' + leak.menus + ' 个菜单 ' + leak.texts + ' 段正文' +
      // a9 第⑤条：**闸扫的区间要写进文案**——字段、词表、比较方式、以及「大小写敏感 / 不忽略空白」。
      '（区间：我这 5 个菜单的 text / saidText 两个字段；词表 ' + forbidden.length + ' 个固定词；' +
      '比较方式是 includes 字面匹配——大小写敏感、不忽略空白、不做语义判断）；命中 ' + leak.hits.length + ' 个' +
      (leak.hits.length ? '（' + leak.hits.join('、') + '）' : '')
    : '**未跑**（筛不出菜单或没有正文）'))
process.exitCode = bad ? 1 : 0